import { Brand } from "@/components/brand";

export default function Home() {
  return (
    <main className="ruled grid min-h-dvh place-items-center px-6">
      <div className="max-w-lg">
        <Brand />
        <h1 className="mt-8 text-4xl font-semibold">Courses you actually finish.</h1>
        <p className="mt-4 text-muted-foreground">SkillHub is being built. The catalog, course player and instructor tools land here next.</p>
      </div>
    </main>
  );
}
