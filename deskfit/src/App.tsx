import React, { useState, useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { AlertScreen } from "./screens/AlertScreen";
import { DashboardScreen } from "./screens/DashboardScreen";
import "./styles.css";

function App() {
  const [label, setLabel] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Attempt to read the window label once component mounts
    try {
      const currentWindow = getCurrentWindow();
      setLabel(currentWindow.label);
    } catch (error) {
      console.error("Failed to get window label:", error);
      setLabel(null); // Set a default state if API call fails
    } finally {
      setIsLoading(false);
    }
  }, []);

  if (isLoading) {
    // Display a minimal loading component while waiting for the window context
    return <div>Loading application...</div>;
  }

  if (!label) {
    // Fallback state if label could not be retrieved
    console.warn("Could not determine window label.");
    return <DashboardScreen />; // Default to Dashboard if initialization fails silently
  }


  if (label === "alert_small") {
    return <AlertScreen mode="small" />;
  }
  if (label === "alert_fullscreen") {
    return <AlertScreen mode="fullscreen" />;
  }
  return <DashboardScreen />;
}

export default App;
