import { PlayerProvider } from "./context/PlayerContext.jsx";
import Sidebar from "./components/Sidebar.jsx";
import MainView from "./components/MainView.jsx";
import Player from "./components/Player.jsx";
import UpdateBanner from "./components/UpdateBanner.jsx";
import DiscordSettings from "./components/DiscordSettings.jsx";
import { DiscordProvider } from "./context/DiscordContext.jsx";

function Shell() {
  return (
    <div className="app">
      <header className="topbar pixel-box">
        <div className="logo">
          <img src="icon.png" alt="PIXELTIFY" className="logo-img pixelated" />
          PIXELTIFY
        </div>
        <DiscordSettings />
      </header>

      <UpdateBanner />

      <div className="layout">
        <Sidebar />
        <MainView />
      </div>

      <Player />
    </div>
  );
}

export default function App() {
  return (
    <PlayerProvider>
      <DiscordProvider>
        <div className="crt-overlay"></div>
        <Shell />
      </DiscordProvider>
    </PlayerProvider>
  );
}
