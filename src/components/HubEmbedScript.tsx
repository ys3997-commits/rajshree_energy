import Script from "next/script";

export function HubEmbedScript() {
  return (
    <Script id="hub-embed" strategy="beforeInteractive">
      {`if(window.self!==window.top)document.documentElement.classList.add("hub-embedded");`}
    </Script>
  );
}
