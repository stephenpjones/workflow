// Main — wraps the three screens in a design canvas

const { DesignCanvas, DCSection, DCArtboard } = window;

function App() {
  return (
    <DesignCanvas>
      <DCSection id="overview" title="Workflow — restructure" subtitle="Casts-first IA. Three core screens for ideation review.">

        <DCArtboard id="casts-list" label="1 · Casts list (landing)" width={1180} height={760}>
          <CastsList />
        </DCArtboard>

        <DCArtboard id="cast-detail" label="2 · Cast detail (lifecycle)" width={1180} height={1000}>
          <CastDetail />
        </DCArtboard>

        <DCArtboard id="route-workspace" label="3 · Route workspace (analysis)" width={1180} height={760}>
          <RouteWorkspace />
        </DCArtboard>

      </DCSection>
    </DesignCanvas>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
