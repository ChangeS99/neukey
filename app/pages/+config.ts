import type { Config } from "vike/types";
import vikeReact from "vike-react/config";
import vikeReactQuery from "vike-react-query/config";

// Default config (can be overridden by pages)
// https://vike.dev/config

const config: Config = {
  // https://vike.dev/head-tags
  title: "Neukey",
  description: "Personal knowledge-mapping and outliner app",

  extends: [vikeReact, vikeReactQuery],

  // The session lives in the browser (localStorage), so the server cannot fetch user data. Render on the client.
  ssr: false,

  queryClientConfig: {
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
      },
    },
  },
};

export default config;
