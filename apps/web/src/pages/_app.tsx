import type { AppProps } from "next/app";
import "@auto-world/design-system/styles.css";
import "../app/site.css";
import "../app/catalogue/catalogue.css";

export default function App({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}
