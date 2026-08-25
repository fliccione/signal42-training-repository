import { StoreProvider, useAnalysis, useAppState, useDispatch } from '../state/store';
import { ApiKeyGate } from './panels/ApiKeyGate';
import { BestBuys } from './panels/BestBuys';
import { CallLog } from './panels/CallLog';
import { PhotoIngest } from './panels/PhotoIngest';
import { BuyVerdict } from './panels/BuyVerdict';
import { CoverageMatrix } from './panels/CoverageMatrix';
import { DeadCapital } from './panels/DeadCapital';
import { LoadBearing } from './panels/LoadBearing';
import { Priorities } from './panels/Priorities';
import { Stats } from './panels/Stats';
import { WardrobeGrid } from './panels/WardrobeGrid';
import './theme.css';

function Section({
  title, note, children,
}: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="section-head">
        <h2>{title}</h2>
        {note && <span className="note">{note}</span>}
      </div>
      {children}
    </section>
  );
}

function Masthead() {
  const { isDemo, items } = useAppState();
  const dispatch = useDispatch();

  return (
    <header className="masthead">
      <div>
        <h1>Wardrobe Auditor</h1>
        <p className="question">Which garment should I buy next — and which one is a waste?</p>
      </div>
      <div className="masthead-meta">
        <span className={`badge${isDemo ? ' live' : ''}`}>
          <span className="dot" />
          {isDemo ? 'demo wardrobe' : `${items.length} garments · yours`}
        </span>
        {!isDemo && (
          <button className="ghost" onClick={() => dispatch({ type: 'resetToDemo' })}>
            Reload the demo wardrobe
          </button>
        )}
      </div>
    </header>
  );
}

function Dashboard() {
  const { report, gaps, error } = useAnalysis();
  const { items } = useAppState();

  if (error || !report || !gaps) {
    return (
      <div className="error">
        <strong>This wardrobe is too large to audit exactly.</strong>
        <p className="prose" style={{ marginBottom: 0 }}>{error}</p>
      </div>
    );
  }

  return (
    <>
      <Section
        title="Should I buy this?"
        note="describe the garment you are holding — no model is consulted to answer"
      >
        <BuyVerdict wardrobe={items} gaps={gaps} />
      </Section>

      <Section title="Where you stand">
        <Stats report={report} />
      </Section>

      <Section
        title="What you can actually wear"
        note={report.emptyContexts.length > 0
          ? `${report.emptyContexts.length} of 12 occasions have nothing at all`
          : 'every occasion is covered'}
      >
        <CoverageMatrix report={report} />
      </Section>

      <Section title="Buy this next" note={`ranked over ${gaps.candidatesEvaluated.toLocaleString('en-GB')} candidate garments, one per slot`}>
        <BestBuys gaps={gaps} />
      </Section>

      <Section title="Dead capital" note="garments you own but barely wear">
        <DeadCapital report={report} />
      </Section>

      <Section title="Quietly holding it together" note="what you could least afford to lose">
        <LoadBearing report={report} />
      </Section>

      <Section title="What you actually dress for" note="zero removes an occasion from the ranking entirely">
        <Priorities />
      </Section>

      <Section title="The wardrobe" note={`${items.length} garments`}>
        <WardrobeGrid report={report} />
      </Section>

      <Section
        title="Read a garment from a photograph"
        note="the model perceives, you confirm, the engine judges"
      >
        <ApiKeyGate />
        <PhotoIngest />
      </Section>

      <Section title="What the model cost" note="every call, prompt and response included">
        <CallLog />
      </Section>

      <footer className="prose" style={{ borderTop: '1px solid var(--ink-600)', paddingTop: 20 }}>
        <p>
          Every figure on this page is enumerated, not estimated: {report.combinationsConsidered.toLocaleString('en-GB')}{' '}
          structural combinations checked against six rules across twelve contexts. The rules are conventions and you
          are welcome to disagree with any specific threshold — they live in one place, <code>RULE_CONFIG</code>.
        </p>
        <p>
          A language model is used twice and never in between: to read a garment off a photograph, and to put a
          verdict into a sentence. It is not asked whether an outfit works, and it is not asked to count. Nothing
          you see above came from a model.
        </p>
      </footer>
    </>
  );
}

export function App() {
  return (
    <StoreProvider>
      <div className="shell">
        <Masthead />
        <Dashboard />
      </div>
    </StoreProvider>
  );
}
