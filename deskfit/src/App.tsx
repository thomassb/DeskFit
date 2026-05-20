import { getCurrentWindow } from "@tauri-apps/api/window";
import { AlertScreen } from "./screens/AlertScreen";
import { DashboardScreen } from "./screens/DashboardScreen";

function App() {
  const label = getCurrentWindow().label;

  if (label === "alert_small") {
    return <AlertScreen mode="small" />;
  }
  if (label === "alert_fullscreen") {
    return <AlertScreen mode="fullscreen" />;
  }
  return <DashboardScreen />;
}

export default App;
