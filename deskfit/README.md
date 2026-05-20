# DeskFit

DeskFit is a Windows desktop exercise reminder app built with Tauri v2, Rust, React, TypeScript, and Tailwind CSS. It runs in the system tray, schedules recurring exercise reminders, shows either a small toast or a fullscreen interruption overlay, and tracks completion history locally with SQLite.

## Features

- System tray application with `Open Dashboard`, pause controls, and exit action
- Local SQLite persistence for exercises, settings, and exercise history
- Configurable recurring exercises with multiple daily schedules and weekday selection
- Global alert mode selection: small toast or fullscreen break screen
- Exercise completion tracking with analytics and history summaries
- Windows startup toggle via registry integration
- Bundled local alert audio playback

## Tech Stack

- Backend: Rust + Tauri v2
- Frontend: React 19 + TypeScript + Vite
- Styling: Tailwind CSS v4
- Database: SQLite via `rusqlite`
- Audio: `rodio`

## Project Structure

```text
src/
	components/        Reusable UI pieces
	screens/           Dashboard and alert screens
	api.ts             Tauri command wrappers
	types.ts           Shared frontend types

src-tauri/
	src/lib.rs         Tauri app setup, tray, scheduler, commands, persistence
	assets/            Bundled native assets such as alert sounds
	capabilities/      Tauri capability configuration
```

## Prerequisites

- Node.js 20+
- npm 10+
- Rust toolchain
- Windows 10 or 11
- Microsoft Visual Studio C++ Build Tools if not already installed for Tauri desktop builds

## Install

```bash
npm install
```

## Development

Run the desktop app in development mode:

```bash
npm run tauri dev
```

Run the frontend only:

```bash
npm run dev
```

Build the frontend bundle:

```bash
npm run build
```

Check the Rust backend:

```bash
cd src-tauri
cargo check
```

## How It Works

1. The Rust backend starts the tray app and initializes the SQLite database.
2. A background scheduler loop checks the current time every 30 seconds.
3. When a schedule matches, DeskFit logs the trigger and opens the configured alert window type.
4. The frontend alert screen lets the user complete, dismiss, or snooze the exercise.
5. Results are stored in SQLite and shown in the dashboard analytics screen.

## Current Behavior

- Closing the main window hides the app to the system tray instead of exiting.
- Alert windows are defined separately from the dashboard window.
- Alert type is configured globally in Settings rather than per exercise.
- Existing older databases are migrated automatically when possible.

## Notes

- This project currently targets Windows.
- App data is stored in the local Tauri application data directory.
- The scheduler and system tray behavior are implemented in Rust, not in the frontend.

## Recommended VS Code Setup

- VS Code
- Tauri extension
- rust-analyzer

## License

No license has been added yet.
