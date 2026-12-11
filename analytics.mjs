// Only the official hosted site loads analytics. Local previews and copies stay offline.
if (location.origin === "https://nicob-44.github.io" && location.pathname.startsWith("/json-pastel/")) {
  const beacon = document.createElement("script");
  beacon.type = "module";
  beacon.src = "https://static.cloudflareinsights.com/beacon.min.js";
  beacon.dataset.cfBeacon = JSON.stringify({ token: "573105a046a442dd8e78a5d75681a946" });
  document.head.append(beacon);
}
