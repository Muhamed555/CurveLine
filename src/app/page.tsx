export default function Home() {
  return (
    <main className="narrow">
      <h1>Curveline</h1>
      <p style={{ marginTop: 16, fontSize: 18 }}>
        A progress curve you can show your client. Plan vs actual, a proof for every milestone,
        and an MCP server so your agents keep it current.
      </p>
      <p className="mute" style={{ marginTop: 16 }}>
        Create a project with <code>npm run project:create -- &quot;My project&quot; --demo</code>, then open the
        share link it prints. Docs and source:{" "}
        <a href="https://github.com/Muhamed555/curveline">github.com/Muhamed555/curveline</a>.
      </p>
    </main>
  );
}
