import { createFileRoute, Link } from "@tanstack/react-router";
import { Leaf, Skull, Users, Waves } from "lucide-react";
import hero from "@/assets/hero-era-of-giants.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Era Of Giants — Jogo de dinossauros 3D multiplayer" },
      { name: "description", content: "Mundo aberto 3D com 19 dinossauros, sete biomas, crescimento e sobrevivência multiplayer." },
      { property: "og:title", content: "Era Of Giants — Jogo de dinossauros 3D multiplayer" },
      { property: "og:description", content: "Mundo aberto 3D com 19 dinossauros, sete biomas, crescimento e sobrevivência multiplayer." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="title-page">
      <img src={hero} alt="Espinossauro na costa e manada de triceratops na savana" className="title-bg" width={1920} height={1088} />
      <div className="title-veil" />
      <div className="title-content">
        <p className="title-kicker">Sobreviva · Cresça · Domine</p>
        <h1 className="font-display title-logo">Era Of Giants</h1>
        <p className="title-sub">Um mundo aberto pré-histórico com 19 espécies, do deserto ao mar aberto.</p>
        <Link to="/menu" className="menu-cta title-cta">Jogar</Link>
        <ul className="title-features">
          <li><Leaf className="size-4" /> 8 herbívoros</li>
          <li><Skull className="size-4" /> 11 carnívoros</li>
          <li><Waves className="size-4" /> 7 biomas</li>
          <li><Users className="size-4" /> Multiplayer</li>
        </ul>
      </div>
    </main>
  );
}
