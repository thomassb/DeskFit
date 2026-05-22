use chrono::{DateTime, Datelike, Duration, Local, TimeZone, Utc};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration as StdDuration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use uuid::Uuid;

#[cfg(windows)]
use {
    std::os::raw::c_void, windows::Win32::Foundation::HWND,
    windows::Win32::UI::WindowsAndMessaging::SetWindowDisplayAffinity,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Exercise {
    id: String,
    name: String,
    description: String,
    schedules: Vec<ScheduleTime>,
    enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum AlertType {
    Small,
    Fullscreen,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScheduleTime {
    hour: u32,
    minute: u32,
    days: Vec<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Outcome {
    Triggered,
    Completed,
    Dismissed,
    Snoozed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExerciseLog {
    id: String,
    exercise_id: String,
    timestamp: DateTime<Utc>,
    outcome: Outcome,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExerciseSummary {
    exercise_id: String,
    exercise_name: String,
    completed: u32,
    dismissed: u32,
    snoozed: u32,
    triggered: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AnalyticsResponse {
    total_week: u32,
    completed_week: u32,
    completion_rate: f64,
    by_exercise: Vec<ExerciseSummary>,
    recent_logs: Vec<ExerciseLog>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PauseState {
    until_unix: Option<i64>,
    indefinite: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum PauseMode {
    OneHour,
    UntilTomorrow,
    Indefinitely,
    Resume,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SettingsResponse {
    start_on_startup: bool,
    pause: PauseState,
    global_alert_type: AlertType,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AlertPayload {
    exercise: Exercise,
    alert_type: AlertType,
    triggered_at: DateTime<Utc>,
}

#[derive(Debug, Clone)]
struct AppState {
    db: Arc<Mutex<Connection>>,
    pause: Arc<Mutex<PauseState>>,
    snoozes: Arc<Mutex<HashMap<String, DateTime<Local>>>>,
    recent_minute_keys: Arc<Mutex<HashSet<String>>>,
    active_small_alert: Arc<Mutex<Option<AlertPayload>>>,
    active_fullscreen_alert: Arc<Mutex<Option<AlertPayload>>>,
    global_alert_type: Arc<Mutex<AlertType>>,
}

fn now_minute_key(exercise_id: &str, now: DateTime<Local>) -> String {
    format!(
        "{}:{}-{}-{}-{}:{}",
        exercise_id,
        now.year(),
        now.month(),
        now.day(),
        now.hour(),
        now.minute()
    )
}

trait DateTimeHourMinute {
    fn hour(&self) -> u32;
    fn minute(&self) -> u32;
}

impl DateTimeHourMinute for DateTime<Local> {
    fn hour(&self) -> u32 {
        chrono::Timelike::hour(self)
    }

    fn minute(&self) -> u32 {
        chrono::Timelike::minute(self)
    }
}

fn bool_to_i64(v: bool) -> i64 {
    if v {
        1
    } else {
        0
    }
}

fn i64_to_bool(v: i64) -> bool {
    v != 0
}

fn app_db_path(app: &AppHandle) -> Result<PathBuf, String> {
    let mut dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("failed to resolve app data directory: {e}"))?;
    std::fs::create_dir_all(&dir)
        .map_err(|e| format!("failed to create app data directory: {e}"))?;
    dir.push("deskfit.sqlite3");
    Ok(dir)
}

fn init_db(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        r#"
      CREATE TABLE IF NOT EXISTS exercises (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        schedules_json TEXT NOT NULL,
        enabled INTEGER NOT NULL,
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS exercise_logs (
        id TEXT PRIMARY KEY,
        exercise_id TEXT NOT NULL,
        timestamp_utc TEXT NOT NULL,
        outcome TEXT NOT NULL,
        FOREIGN KEY(exercise_id) REFERENCES exercises(id)
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    "#,
    )
    .map_err(|e| format!("failed to initialize database schema: {e}"))?;

    migrate_exercises_table(conn)?;

    Ok(())
}

fn migrate_exercises_table(conn: &Connection) -> Result<(), String> {
    let mut stmt = conn
        .prepare("PRAGMA table_info(exercises)")
        .map_err(|e| format!("failed preparing exercises table info query: {e}"))?;
    let columns = stmt
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| format!("failed reading exercises table info rows: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("failed collecting exercises table info: {e}"))?;

    if !columns.iter().any(|name| name == "alert_type") {
        return Ok(());
    }

    conn.execute_batch(
        r#"
        PRAGMA foreign_keys = OFF;
        BEGIN TRANSACTION;
        CREATE TABLE exercises_new (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL,
          schedules_json TEXT NOT NULL,
          enabled INTEGER NOT NULL,
          created_at_utc TEXT NOT NULL,
          updated_at_utc TEXT NOT NULL
        );

        INSERT INTO exercises_new (id, name, description, schedules_json, enabled, created_at_utc, updated_at_utc)
        SELECT id, name, description, schedules_json, enabled, created_at_utc, updated_at_utc
        FROM exercises;

        DROP TABLE exercises;
        ALTER TABLE exercises_new RENAME TO exercises;
        COMMIT;
        PRAGMA foreign_keys = ON;
        "#,
    )
    .map_err(|e| format!("failed migrating exercises table: {e}"))?;

    Ok(())
}

fn save_setting(conn: &Connection, key: &str, value: &str) -> Result<(), String> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        params![key, value],
    )
    .map_err(|e| format!("failed saving setting '{key}': {e}"))?;
    Ok(())
}

fn get_setting(conn: &Connection, key: &str) -> Result<Option<String>, String> {
    let mut stmt = conn
        .prepare("SELECT value FROM settings WHERE key = ?1")
        .map_err(|e| format!("failed preparing settings query for '{key}': {e}"))?;
    let mut rows = stmt
        .query(params![key])
        .map_err(|e| format!("failed querying setting '{key}': {e}"))?;
    if let Some(row) = rows
        .next()
        .map_err(|e| format!("failed reading setting row '{key}': {e}"))?
    {
        let value: String = row
            .get(0)
            .map_err(|e| format!("failed reading setting value '{key}': {e}"))?;
        Ok(Some(value))
    } else {
        Ok(None)
    }
}

fn parse_settings(conn: &Connection) -> Result<SettingsResponse, String> {
    let start_on_startup = get_setting(conn, "start_on_startup")?
        .map(|v| v == "1")
        .unwrap_or(false);
    let until_unix = get_setting(conn, "pause_until_unix")?
        .and_then(|v| v.parse::<i64>().ok())
        .filter(|v| *v > 0);
    let indefinite = get_setting(conn, "pause_indefinite")?
        .map(|v| v == "1")
        .unwrap_or(false);
    let global_alert_type = match get_setting(conn, "global_alert_type")?
        .unwrap_or_else(|| String::from("small"))
        .as_str()
    {
        "fullscreen" => AlertType::Fullscreen,
        _ => AlertType::Small,
    };

    Ok(SettingsResponse {
        start_on_startup,
        pause: PauseState {
            until_unix,
            indefinite,
        },
        global_alert_type,
    })
}

fn row_to_exercise(row: &rusqlite::Row<'_>) -> rusqlite::Result<Exercise> {
    let schedules_json: String = row.get("schedules_json")?;
    let schedules = serde_json::from_str::<Vec<ScheduleTime>>(&schedules_json).unwrap_or_default();

    Ok(Exercise {
        id: row.get("id")?,
        name: row.get("name")?,
        description: row.get("description")?,
        schedules,
        enabled: i64_to_bool(row.get::<_, i64>("enabled")?),
    })
}

fn get_all_exercises(conn: &Connection) -> Result<Vec<Exercise>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, name, description, schedules_json, enabled
            FROM exercises ORDER BY name ASC",
        )
        .map_err(|e| format!("failed preparing exercise query: {e}"))?;
    let rows = stmt
        .query_map([], row_to_exercise)
        .map_err(|e| format!("failed mapping exercises: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("failed collecting exercises: {e}"))
}

fn insert_log(conn: &Connection, exercise_id: &str, outcome: &Outcome) -> Result<(), String> {
    let id = Uuid::new_v4().to_string();
    let timestamp = Utc::now().to_rfc3339();
    let outcome_text = match outcome {
        Outcome::Triggered => "triggered",
        Outcome::Completed => "completed",
        Outcome::Dismissed => "dismissed",
        Outcome::Snoozed => "snoozed",
    };

    conn.execute(
        "INSERT INTO exercise_logs (id, exercise_id, timestamp_utc, outcome) VALUES (?1, ?2, ?3, ?4)",
        params![id, exercise_id, timestamp, outcome_text],
    )
    .map_err(|e| format!("failed inserting exercise log: {e}"))?;
    Ok(())
}

fn should_pause(pause: &PauseState) -> bool {
    if pause.indefinite {
        return true;
    }
    if let Some(until) = pause.until_unix {
        return Utc::now().timestamp() < until;
    }
    false
}

fn open_main_dashboard(app: &AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.set_focus();
    }
}

/// Excludes a window from screen captures (Teams, Zoom, Discord, Snipping Tool, etc.)
/// This uses SetWindowDisplayAffinity with WDA_EXCLUDEFROMCAPTURE on Windows 10 2004+
#[cfg(windows)]
fn set_window_capture_exclusion(hwnd: *mut c_void) {
    use windows::Win32::UI::WindowsAndMessaging::WDA_EXCLUDEFROMCAPTURE;

    let hwnd = HWND(hwnd);

    // Safety: We're calling a Windows API with a valid HWND pointer
    unsafe {
        let _ = SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE);
    }
}

#[cfg(not(windows))]
fn set_window_capture_exclusion(_hwnd: *mut c_void) {
    // No-op on non-Windows platforms
}

fn place_small_alert_window(window: &tauri::WebviewWindow, app: &AppHandle) {
    if let Ok(Some(monitor)) = app.primary_monitor() {
        let size = monitor.size();
        let x = (size.width as f64 - 440.0).max(0.0);
        let y = (size.height as f64 - 250.0).max(0.0);
        let _ = window.set_position(tauri::LogicalPosition::new(x, y));
    }
}

fn next_due_for_exercise(exercise: &Exercise, now: DateTime<Local>) -> Option<DateTime<Local>> {
    if !exercise.enabled {
        return None;
    }

    let mut next_due: Option<DateTime<Local>> = None;
    let base_weekday = now.weekday().num_days_from_sunday();

    for day_offset in 0..8_i64 {
        let weekday = (base_weekday + day_offset as u32) % 7;
        let date = now.date_naive() + Duration::days(day_offset);

        for schedule in &exercise.schedules {
            if !schedule.days.contains(&weekday) {
                continue;
            }

            let Some(naive_dt) = date.and_hms_opt(schedule.hour, schedule.minute, 0) else {
                continue;
            };

            let local = Local.from_local_datetime(&naive_dt);
            let candidate = local
                .single()
                .or_else(|| local.earliest())
                .or_else(|| local.latest());

            if let Some(dt) = candidate {
                if dt < now {
                    continue;
                }
                next_due = Some(match next_due {
                    Some(current) if current <= dt => current,
                    _ => dt,
                });
            }
        }
    }

    next_due
}

fn format_duration_until(next: DateTime<Local>, now: DateTime<Local>) -> String {
    let seconds = (next - now).num_seconds().max(0);
    if seconds < 60 {
        return String::from("less than a minute");
    }

    let total_minutes = seconds / 60;
    let hours = total_minutes / 60;
    let minutes = total_minutes % 60;

    if hours == 0 {
        return format!("{minutes}m");
    }
    if minutes == 0 {
        return format!("{hours}h");
    }
    format!("{hours}h {minutes}m")
}

fn compute_tray_tooltip(state: &AppState) -> String {
    let now = Local::now();

    if let Ok(pause) = state.pause.lock() {
        if should_pause(&pause) {
            return String::from("DeskFit\nReminders are paused");
        }
    }

    let exercises = {
        let Ok(conn) = state.db.lock() else {
            return String::from("DeskFit");
        };
        match get_all_exercises(&conn) {
            Ok(v) => v,
            Err(_) => return String::from("DeskFit"),
        }
    };

    let mut next_item: Option<(String, DateTime<Local>)> = None;
    for exercise in exercises {
        if let Some(next_due) = next_due_for_exercise(&exercise, now) {
            match &next_item {
                Some((_, current_due)) if *current_due <= next_due => {}
                _ => {
                    next_item = Some((exercise.name.clone(), next_due));
                }
            }
        }
    }

    if let Some((name, due)) = next_item {
        let until = format_duration_until(due, now);
        return format!("Next exercise: {name}\nIn: {until}");
    }

    String::from("DeskFit\nNo scheduled exercises")
}

fn update_tray_tooltip(app: &AppHandle, state: &AppState) {
    if let Some(tray) = app.tray_by_id("deskfit_tray") {
        let tooltip = compute_tray_tooltip(state);
        let _ = tray.set_tooltip(Some(&tooltip));
    }
}

fn trigger_alert_window(
    app: &AppHandle,
    state: &AppState,
    exercise: Exercise,
    alert_type: AlertType,
) {
    let payload = AlertPayload {
        exercise: exercise.clone(),
        alert_type: alert_type.clone(),
        triggered_at: Utc::now(),
    };

    let (label, route) = match alert_type {
        AlertType::Small => ("alert_small", "#/alert-small"),
        AlertType::Fullscreen => ("alert_fullscreen", "#/alert-fullscreen"),
    };

    if label == "alert_small" {
        if let Ok(mut guard) = state.active_small_alert.lock() {
            *guard = Some(payload.clone());
        }
    } else if let Ok(mut guard) = state.active_fullscreen_alert.lock() {
        *guard = Some(payload.clone());
    }

    if let Some(window) = app.get_webview_window(label) {
        let _ = window.show();
        let _ = window.set_focus();
        if label == "alert_small" {
            place_small_alert_window(&window, app);
        }
        let _ = app.emit("deskfit://alert-fired", payload);
        return;
    }

    let mut builder = WebviewWindowBuilder::new(app, label, WebviewUrl::App(route.into()))
        .title("DeskFit Alert")
        .visible(true)
        .always_on_top(true);

    if label == "alert_small" {
        builder = builder
            .inner_size(420.0, 220.0)
            .decorations(false)
            .resizable(false);
    } else {
        builder = builder
            .decorations(false)
            .fullscreen(true)
            .resizable(false)
            .maximizable(false)
            .minimizable(false)
            .closable(false);
    }

    if let Ok(window) = builder.build() {
        if label == "alert_small" {
            place_small_alert_window(&window, app);
        } else {
            // Exclude fullscreen alert window from screen captures (Teams, Zoom, Discord, etc.)
            #[cfg(windows)]
            {
                use raw_window_handle::HasWindowHandle;
                if let Ok(handle) = window.window_handle() {
                    if let raw_window_handle::RawWindowHandle::Win32(win32_handle) = handle.as_raw()
                    {
                        set_window_capture_exclusion(win32_handle.hwnd.get() as *mut c_void);
                    }
                }
            }
        }
        let _ = app.emit("deskfit://alert-fired", payload);
    }
}

fn run_scheduler(app: AppHandle, state: AppState) {
    std::thread::spawn(move || loop {
        std::thread::sleep(StdDuration::from_secs(30));

        update_tray_tooltip(&app, &state);

        let pause_snapshot = {
            match state.pause.lock() {
                Ok(g) => g.clone(),
                Err(_) => continue,
            }
        };
        if should_pause(&pause_snapshot) {
            continue;
        }

        let now = Local::now();

        if let Ok(mut snoozes) = state.snoozes.lock() {
            let due_ids = snoozes
                .iter()
                .filter_map(|(id, dt)| if *dt <= now { Some(id.clone()) } else { None })
                .collect::<Vec<_>>();

            if !due_ids.is_empty() {
                let current_alert_type = state
                    .global_alert_type
                    .lock()
                    .map(|g| g.clone())
                    .unwrap_or_else(|_| AlertType::Small);
                if let Ok(conn) = state.db.lock() {
                    for id in &due_ids {
                        let mut stmt = match conn.prepare(
                            "SELECT id, name, description, schedules_json, enabled
                                 FROM exercises WHERE id = ?1",
                        ) {
                            Ok(s) => s,
                            Err(_) => continue,
                        };
                        let fetched = stmt.query_row(params![id], row_to_exercise);
                        if let Ok(exercise) = fetched {
                            let _ = insert_log(&conn, &exercise.id, &Outcome::Triggered);
                            trigger_alert_window(
                                &app,
                                &state,
                                exercise,
                                current_alert_type.clone(),
                            );
                        }
                    }
                }

                for id in due_ids {
                    snoozes.remove(&id);
                }
            }
        }

        let exercises = {
            let conn = match state.db.lock() {
                Ok(c) => c,
                Err(_) => continue,
            };
            match get_all_exercises(&conn) {
                Ok(v) => v,
                Err(_) => continue,
            }
        };

        for exercise in exercises {
            if !exercise.enabled {
                continue;
            }
            let today = now.weekday().num_days_from_sunday();
            let due = exercise.schedules.iter().any(|s| {
                s.hour == now.hour() && s.minute == now.minute() && s.days.contains(&today)
            });
            if !due {
                continue;
            }

            let key = now_minute_key(&exercise.id, now);
            let should_fire = {
                if let Ok(mut recent) = state.recent_minute_keys.lock() {
                    if recent.contains(&key) {
                        false
                    } else {
                        recent.insert(key.clone());
                        true
                    }
                } else {
                    false
                }
            };
            if !should_fire {
                continue;
            }

            if let Ok(conn) = state.db.lock() {
                let _ = insert_log(&conn, &exercise.id, &Outcome::Triggered);
            }
            let current_alert_type = state
                .global_alert_type
                .lock()
                .map(|g| g.clone())
                .unwrap_or_else(|_| AlertType::Small);
            trigger_alert_window(&app, &state, exercise, current_alert_type);
        }

        if let Ok(mut recent) = state.recent_minute_keys.lock() {
            if recent.len() > 2000 {
                recent.clear();
            }
        }
    });
}

#[cfg(windows)]
fn set_windows_startup(enabled: bool) -> Result<(), String> {
    use winreg::enums::{HKEY_CURRENT_USER, KEY_WRITE};
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let run_path = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    let key = hkcu
        .open_subkey_with_flags(run_path, KEY_WRITE)
        .map_err(|e| format!("failed opening startup registry key: {e}"))?;

    if enabled {
        let exe =
            std::env::current_exe().map_err(|e| format!("failed resolving current exe: {e}"))?;
        let value = exe
            .to_str()
            .ok_or_else(|| String::from("failed converting exe path to string"))?
            .to_string();
        key.set_value("DeskFit", &value)
            .map_err(|e| format!("failed setting startup registry value: {e}"))?;
    } else {
        let _ = key.delete_value("DeskFit");
    }

    Ok(())
}

#[cfg(not(windows))]
fn set_windows_startup(_enabled: bool) -> Result<(), String> {
    Ok(())
}

#[tauri::command]
fn list_exercises(state: tauri::State<AppState>) -> Result<Vec<Exercise>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| String::from("database lock poisoned"))?;
    get_all_exercises(&conn)
}

#[tauri::command]
fn upsert_exercise(
    state: tauri::State<AppState>,
    mut exercise: Exercise,
) -> Result<Exercise, String> {
    if exercise.id.trim().is_empty() {
        exercise.id = Uuid::new_v4().to_string();
    }
    if exercise.name.trim().is_empty() {
        return Err(String::from("exercise name is required"));
    }
    let schedules_json = serde_json::to_string(&exercise.schedules)
        .map_err(|e| format!("failed serializing schedules: {e}"))?;
    let now = Utc::now().to_rfc3339();

    let conn = state
        .db
        .lock()
        .map_err(|_| String::from("database lock poisoned"))?;
    conn.execute(
        "INSERT INTO exercises (id, name, description, schedules_json, enabled, created_at_utc, updated_at_utc)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
         ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,
          description=excluded.description,
          schedules_json=excluded.schedules_json,
          enabled=excluded.enabled,
          updated_at_utc=excluded.updated_at_utc",
        params![
            exercise.id,
            exercise.name,
            exercise.description,
            schedules_json,
            bool_to_i64(exercise.enabled),
            now
        ],
    )
    .map_err(|e| format!("failed upserting exercise: {e}"))?;

    Ok(exercise)
}

#[tauri::command]
fn delete_exercise(state: tauri::State<AppState>, id: String) -> Result<(), String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| String::from("database lock poisoned"))?;
    
    // First delete all exercise logs for this exercise (due to foreign key constraint)
    conn.execute(
        "DELETE FROM exercise_logs WHERE exercise_id = ?1",
        params![id],
    )
    .map_err(|e| format!("failed deleting exercise logs: {e}"))?;
    
    // Then delete the exercise itself
    conn.execute("DELETE FROM exercises WHERE id = ?1", params![id])
        .map_err(|e| format!("failed deleting exercise: {e}"))?;
    
    Ok(())
}

#[tauri::command]
fn record_outcome(
    app: AppHandle,
    state: tauri::State<AppState>,
    exercise_id: String,
    outcome: Outcome,
    snooze_minutes: Option<u64>,
) -> Result<(), String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| String::from("database lock poisoned"))?;
    insert_log(&conn, &exercise_id, &outcome)?;
    drop(conn);

    if matches!(outcome, Outcome::Snoozed) {
        let minutes = snooze_minutes.unwrap_or(5).max(1);
        if let Ok(mut snoozes) = state.snoozes.lock() {
            snoozes.insert(
                exercise_id.clone(),
                Local::now() + Duration::minutes(minutes as i64),
            );
        }
    }

    if let Ok(mut current) = state.active_small_alert.lock() {
        if current
            .as_ref()
            .map(|a| a.exercise.id == exercise_id)
            .unwrap_or(false)
        {
            *current = None;
            if let Some(w) = app.get_webview_window("alert_small") {
                let _ = w.hide();
            }
        }
    }

    if let Ok(mut current) = state.active_fullscreen_alert.lock() {
        if current
            .as_ref()
            .map(|a| a.exercise.id == exercise_id)
            .unwrap_or(false)
        {
            *current = None;
            if let Some(w) = app.get_webview_window("alert_fullscreen") {
                let _ = w.hide();
            }
        }
    }

    Ok(())
}

#[tauri::command]
fn get_current_alert(state: tauri::State<AppState>, label: String) -> Option<AlertPayload> {
    if label == "alert_small" {
        return state.active_small_alert.lock().ok().and_then(|g| g.clone());
    }
    if label == "alert_fullscreen" {
        return state
            .active_fullscreen_alert
            .lock()
            .ok()
            .and_then(|g| g.clone());
    }
    None
}
#[tauri::command]
fn reset_analytics_history(state: tauri::State<AppState>) -> Result<(), String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| String::from("database lock poisoned"))?;
    conn.execute("DELETE FROM exercise_logs", [])
        .map_err(|e| format!("failed resetting analytics/history logs: {e}"))?;
    Ok(())
}

#[tauri::command]
fn set_pause_mode(state: tauri::State<AppState>, mode: PauseMode) -> Result<PauseState, String> {
    let mut pause = state
        .pause
        .lock()
        .map_err(|_| String::from("pause state lock poisoned"))?;
    match mode {
        PauseMode::OneHour => {
            pause.indefinite = false;
            pause.until_unix = Some((Utc::now() + Duration::hours(1)).timestamp());
        }
        PauseMode::UntilTomorrow => {
            let tomorrow = (Local::now() + Duration::days(1))
                .date_naive()
                .and_hms_opt(0, 0, 0)
                .ok_or_else(|| String::from("failed creating tomorrow boundary"))?;
            let local_dt = Local
                .from_local_datetime(&tomorrow)
                .single()
                .ok_or_else(|| String::from("failed resolving local datetime for tomorrow"))?;
            pause.indefinite = false;
            pause.until_unix = Some(local_dt.with_timezone(&Utc).timestamp());
        }
        PauseMode::Indefinitely => {
            pause.indefinite = true;
            pause.until_unix = None;
        }
        PauseMode::Resume => {
            pause.indefinite = false;
            pause.until_unix = None;
        }
    }

    let snapshot = pause.clone();
    drop(pause);

    let conn = state
        .db
        .lock()
        .map_err(|_| String::from("database lock poisoned"))?;
    save_setting(
        &conn,
        "pause_until_unix",
        &snapshot.until_unix.unwrap_or(0).to_string(),
    )?;
    save_setting(
        &conn,
        "pause_indefinite",
        if snapshot.indefinite { "1" } else { "0" },
    )?;

    Ok(snapshot)
}

#[tauri::command]
fn get_settings(state: tauri::State<AppState>) -> Result<SettingsResponse, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| String::from("database lock poisoned"))?;
    parse_settings(&conn)
}

#[tauri::command]
fn set_start_on_startup(state: tauri::State<AppState>, enabled: bool) -> Result<(), String> {
    set_windows_startup(enabled)?;
    let conn = state
        .db
        .lock()
        .map_err(|_| String::from("database lock poisoned"))?;
    save_setting(&conn, "start_on_startup", if enabled { "1" } else { "0" })
}

#[tauri::command]
fn set_global_alert_type(
    state: tauri::State<AppState>,
    alert_type: AlertType,
) -> Result<AlertType, String> {
    {
        let mut guard = state
            .global_alert_type
            .lock()
            .map_err(|_| String::from("global alert type lock poisoned"))?;
        *guard = alert_type.clone();
    }

    let conn = state
        .db
        .lock()
        .map_err(|_| String::from("database lock poisoned"))?;
    let stored = match alert_type {
        AlertType::Small => "small",
        AlertType::Fullscreen => "fullscreen",
    };
    save_setting(&conn, "global_alert_type", stored)?;
    Ok(alert_type)
}

#[tauri::command]
fn analytics(state: tauri::State<AppState>) -> Result<AnalyticsResponse, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| String::from("database lock poisoned"))?;
    let week_ago = (Utc::now() - Duration::days(7)).to_rfc3339();

    let mut by_exercise_stmt = conn
        .prepare(
            "SELECT e.id,
                    e.name,
                    SUM(CASE WHEN l.outcome = 'completed' THEN 1 ELSE 0 END) AS completed,
                    SUM(CASE WHEN l.outcome = 'dismissed' THEN 1 ELSE 0 END) AS dismissed,
                    SUM(CASE WHEN l.outcome = 'snoozed' THEN 1 ELSE 0 END) AS snoozed,
                    SUM(CASE WHEN l.outcome = 'triggered' THEN 1 ELSE 0 END) AS triggered
             FROM exercises e
             LEFT JOIN exercise_logs l ON l.exercise_id = e.id
             GROUP BY e.id, e.name
             ORDER BY e.name ASC",
        )
        .map_err(|e| format!("failed preparing analytics by exercise query: {e}"))?;

    let by_exercise_iter = by_exercise_stmt
        .query_map([], |row| {
            Ok(ExerciseSummary {
                exercise_id: row.get(0)?,
                exercise_name: row.get(1)?,
                completed: row.get::<_, i64>(2)? as u32,
                dismissed: row.get::<_, i64>(3)? as u32,
                snoozed: row.get::<_, i64>(4)? as u32,
                triggered: row.get::<_, i64>(5)? as u32,
            })
        })
        .map_err(|e| format!("failed querying analytics by exercise: {e}"))?;
    let by_exercise = by_exercise_iter
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("failed collecting analytics by exercise: {e}"))?;

    let total_week = conn
        .query_row(
            "SELECT COUNT(*) FROM exercise_logs WHERE timestamp_utc >= ?1 AND outcome IN ('completed', 'dismissed', 'snoozed')",
            params![week_ago],
            |row| row.get::<_, i64>(0),
        )
        .map_err(|e| format!("failed querying total week logs: {e}"))? as u32;

    let completed_week = conn
        .query_row(
            "SELECT COUNT(*) FROM exercise_logs WHERE timestamp_utc >= ?1 AND outcome = 'completed'",
            params![week_ago],
            |row| row.get::<_, i64>(0),
        )
        .map_err(|e| format!("failed querying completed week logs: {e}"))? as u32;

    let completion_rate = if total_week == 0 {
        0.0
    } else {
        (completed_week as f64 / total_week as f64) * 100.0
    };

    let mut recent_stmt = conn
        .prepare(
            "SELECT id, exercise_id, timestamp_utc, outcome
             FROM exercise_logs
             ORDER BY timestamp_utc DESC
             LIMIT 25",
        )
        .map_err(|e| format!("failed preparing recent logs query: {e}"))?;

    let recent_logs = recent_stmt
        .query_map([], |row| {
            let outcome_text: String = row.get(3)?;
            let outcome = match outcome_text.as_str() {
                "completed" => Outcome::Completed,
                "dismissed" => Outcome::Dismissed,
                "snoozed" => Outcome::Snoozed,
                _ => Outcome::Triggered,
            };

            let timestamp_raw: String = row.get(2)?;
            let timestamp = DateTime::parse_from_rfc3339(&timestamp_raw)
                .map(|dt| dt.with_timezone(&Utc))
                .unwrap_or_else(|_| Utc::now());

            Ok(ExerciseLog {
                id: row.get(0)?,
                exercise_id: row.get(1)?,
                timestamp,
                outcome,
            })
        })
        .map_err(|e| format!("failed querying recent logs: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("failed collecting recent logs: {e}"))?;

    Ok(AnalyticsResponse {
        total_week,
        completed_week,
        completion_rate,
        by_exercise,
        recent_logs,
    })
}

#[tauri::command]
fn play_alert_sound() -> Result<(), String> {
    use rodio::{stream::DeviceSinkBuilder, Decoder, Source};
    use std::io::Cursor;

    let mut sink = DeviceSinkBuilder::from_default_device()
        .map_err(|e| format!("failed selecting default audio device: {e}"))?
        .open_stream()
        .map_err(|e| format!("failed opening audio stream: {e}"))?;
    sink.log_on_drop(false);

    let source = Decoder::new(Cursor::new(
        include_bytes!("../assets/happy_energized_alarm.wav").as_slice(),
    ))
    .map_err(|e| format!("failed decoding alert sound asset: {e}"))?;

    let playback_duration = source
        .total_duration()
        .unwrap_or_else(|| StdDuration::from_millis(1200));

    std::thread::spawn(move || {
        sink.mixer().add(source.amplify(0.35));
        std::thread::sleep(playback_duration + StdDuration::from_millis(100));
    });

    Ok(())
}

fn setup_tray(app: &AppHandle) -> Result<(), String> {
    let open_item = MenuItem::with_id(app, "open_dashboard", "Open Dashboard", true, None::<&str>)
        .map_err(|e| format!("failed creating tray menu item Open Dashboard: {e}"))?;
    let pause_1h = MenuItem::with_id(
        app,
        "pause_1h",
        "Pause Reminders (1 hour)",
        true,
        None::<&str>,
    )
    .map_err(|e| format!("failed creating tray menu item Pause 1h: {e}"))?;
    let pause_tomorrow = MenuItem::with_id(
        app,
        "pause_tomorrow",
        "Pause Reminders (Until Tomorrow)",
        true,
        None::<&str>,
    )
    .map_err(|e| format!("failed creating tray menu item Pause Until Tomorrow: {e}"))?;
    let pause_forever = MenuItem::with_id(
        app,
        "pause_forever",
        "Pause Reminders (Indefinitely)",
        true,
        None::<&str>,
    )
    .map_err(|e| format!("failed creating tray menu item Pause Indefinitely: {e}"))?;
    let resume = MenuItem::with_id(app, "pause_resume", "Resume Reminders", true, None::<&str>)
        .map_err(|e| format!("failed creating tray menu item Resume: {e}"))?;
    let separator = PredefinedMenuItem::separator(app)
        .map_err(|e| format!("failed creating tray separator item: {e}"))?;
    let exit_item = MenuItem::with_id(app, "exit_app", "Exit", true, None::<&str>)
        .map_err(|e| format!("failed creating tray menu item Exit: {e}"))?;

    let pause_submenu = Submenu::with_items(
        app,
        "Pause Reminders",
        true,
        &[&pause_1h, &pause_tomorrow, &pause_forever, &resume],
    )
    .map_err(|e| format!("failed creating tray submenu Pause Reminders: {e}"))?;

    let tray_menu = Menu::with_items(app, &[&open_item, &pause_submenu, &separator, &exit_item])
        .map_err(|e| format!("failed creating tray menu: {e}"))?;

    TrayIconBuilder::with_id("deskfit_tray")
        .icon(
            app.default_window_icon()
                .ok_or_else(|| String::from("default window icon not available"))?
                .clone(),
        )
        .tooltip("DeskFit")
        .menu(&tray_menu)
        .on_menu_event(|app_handle, event| {
            let app = app_handle.clone();
            match event.id.as_ref() {
                "open_dashboard" => {
                    open_main_dashboard(&app);
                }
                "pause_1h" => {
                    if let Some(state) = app.try_state::<AppState>() {
                        let _ = set_pause_mode(state, PauseMode::OneHour);
                    }
                }
                "pause_tomorrow" => {
                    if let Some(state) = app.try_state::<AppState>() {
                        let _ = set_pause_mode(state, PauseMode::UntilTomorrow);
                    }
                }
                "pause_forever" => {
                    if let Some(state) = app.try_state::<AppState>() {
                        let _ = set_pause_mode(state, PauseMode::Indefinitely);
                    }
                }
                "pause_resume" => {
                    if let Some(state) = app.try_state::<AppState>() {
                        let _ = set_pause_mode(state, PauseMode::Resume);
                    }
                }
                "exit_app" => {
                    app.exit(0);
                }
                _ => {}
            }
        })
        .build(app)
        .map_err(|e| format!("failed building tray icon: {e}"))?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let app_handle = app.handle().clone();
            let db_path = app_db_path(&app_handle)?;
            let conn =
                Connection::open(db_path).map_err(|e| format!("failed opening sqlite DB: {e}"))?;
            init_db(&conn)?;

            let settings = parse_settings(&conn)?;
            let state = AppState {
                db: Arc::new(Mutex::new(conn)),
                pause: Arc::new(Mutex::new(settings.pause.clone())),
                snoozes: Arc::new(Mutex::new(HashMap::new())),
                recent_minute_keys: Arc::new(Mutex::new(HashSet::new())),
                active_small_alert: Arc::new(Mutex::new(None)),
                active_fullscreen_alert: Arc::new(Mutex::new(None)),
                global_alert_type: Arc::new(Mutex::new(settings.global_alert_type.clone())),
            };

            setup_tray(&app_handle)?;

            app.manage(state.clone());
            update_tray_tooltip(&app_handle, &state);
            run_scheduler(app_handle, state);

            Ok(())
        })
        .on_window_event(|window, event| {
            let label = window.label().to_string();
            match event {
                WindowEvent::CloseRequested { api, .. } => {
                    if label == "main" {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                    if label == "alert_fullscreen" {
                        api.prevent_close();
                    }
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            list_exercises,
            upsert_exercise,
            delete_exercise,
            record_outcome,
            get_current_alert,
            set_pause_mode,
            reset_analytics_history,
            get_settings,
            set_global_alert_type,
            set_start_on_startup,
            analytics,
            play_alert_sound
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
