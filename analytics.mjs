// Only the editor and About page on the official HTTPS origin load the beacon.
if (location.origin === "https://jsonpastel.net" && ["/", "/index.html", "/about.html"].includes(location.pathname)) {
  const beacon = document.createElement("script");
  beacon.type = "module";
  beacon.src = "https://static.cloudflareinsights.com/beacon.min.js";
  beacon.dataset.cfBeacon = JSON.stringify({ token: "573105a046a442dd8e78a5d75681a946" });
  document.head.append(beacon);
}
