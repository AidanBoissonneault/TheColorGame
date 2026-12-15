import { createApp } from "vue";
import { games, isGame } from "@byaidan/sdk/contracts";
import "@byaidan/sdk/visuals/tokens.css";
import "../../../packages/ui/src/styles/global.css";
import "@byaidan/sdk/visuals/board.css";
import "../../../packages/ui/src/styles/sweep.css";
import { installUiAccents } from "../../../packages/ui/src/services/ui-accents";

const route = location.pathname.split("/")[1]!;

if (isGame(route)) document.title = games[route].title + " ByAidan";
const root =
  route === "poker"
    ? import("../../the-memory-holdem-game/src/App.vue")
    : route === "color"
      ? import("../../the-color-game/src/App.vue")
      : import("./platform/Hub.vue");
void root.then(({ default: App }) => createApp(App).mount("#app"));
const disposeUiAccents = installUiAccents(document.getElementById("app")!);
import.meta.hot?.dispose(disposeUiAccents);
