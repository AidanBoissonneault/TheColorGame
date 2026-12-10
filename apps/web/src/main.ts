import { createApp } from "vue";
import App from "./App.vue";
import "./styles/tokens.css";
import "./styles/global.css";
import "./styles/board.css";
import "./styles/sweep.css";
import { installUiAccents } from "./services/ui-accents";

createApp(App).mount("#app");
const disposeUiAccents = installUiAccents(document.getElementById("app")!);
import.meta.hot?.dispose(disposeUiAccents);
