/// <reference types="vite/client" />

declare module "react-dom/server.browser" {
  import type * as Server from "react-dom/server";
  const server: typeof Server;
  export default server;
  export * from "react-dom/server";
}
