import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kowalsky Ferragens — Estoque & Caixa",
    short_name: "Kowalsky",
    description: "Controle de estoque e frente de caixa para loja de ferragens e materiais de construção.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#000000",
    theme_color: "#000000",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Caixa (PDV)", url: "/pdv", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Novo produto", url: "/produtos/novo", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
