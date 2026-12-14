import { createApp } from "vue";
import { games, isGame } from "@byaidan/sdk/contracts";
import "@byaidan/sdk/visuals/tokens.css";
import "./styles/global.css";
import "@byaidan/sdk/visuals/board.css";
import "./styles/sweep.css";
import { installUiAccents } from "./services/ui-accents";

const route = location.pathname.split("/")[1]!;
const color = route === "color";
if (isGame(route)) document.title = games[route].title + " ByAidan";
const root = color ? import("./App.vue") : import("./platform/Hub.vue");
void root.then(({ default: App }) => createApp(App).mount("#app"));
const disposeUiAccents = installUiAccents(document.getElementById("app")!);
import.meta.hot?.dispose(disposeUiAccents);
