import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "in.grkone.mfc.rider",
  appName: "MFC Rider",
  webDir: "out",
  android: {
    backgroundColor: "#431407",
  },
  server: {
    androidScheme: "https",
  },
};

export default config;
