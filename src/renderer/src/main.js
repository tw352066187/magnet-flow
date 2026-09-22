import { createApp } from "vue";
import ArcoVue from "@arco-design/web-vue";
import ArcoVueIcon from "@arco-design/web-vue/es/icon";
import { Message, Modal } from "@arco-design/web-vue";
import { createPinia } from "pinia";
import { defineMpvVideoElement } from "electron-mpv-video/renderer";
import App from "./App.vue";
import router from "./router";
import { registerMotion } from "./utils/motion";
import "@arco-design/web-vue/dist/arco.css";
import "./assets/styles.css";

registerMotion();

defineMpvVideoElement();

const app = createApp(App);
app.use(ArcoVue);
app.use(ArcoVueIcon);
app.use(createPinia());
app.use(router);

Message._context = app._context;
Modal._context = app._context;

app.mount("#app");
