import "@fontsource/baloo-bhai-2/500.css";
import "@fontsource/baloo-bhai-2/600.css";
import "@fontsource/baloo-bhai-2/700.css";
import "@fontsource/baloo-bhai-2/800.css";
import "./styles.css";
import { banner, setupChrome } from "./kit/native";
import { currentScreen, go, onScreenChange } from "./kit/ui";
import { titleScreen } from "./screens";
import { installTestHooks } from "./testhooks";

onScreenChange((s) => void banner(s.banner));
history.pushState({ g: 1 }, "");
window.addEventListener("popstate", () => {
  if (currentScreen()?.back?.()) history.pushState({ g: 1 }, "");
});
installTestHooks();
setupChrome("#FCE3C0", false)
  .catch((e) => console.warn("chrome", e))
  .finally(() => go(titleScreen()));
