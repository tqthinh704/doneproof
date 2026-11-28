import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Text, Stack, Inline, Lozenge, Link, Button, SectionMessage, Spinner } from '@forge/react';
import { invoke } from '@forge/bridge';

const STATUS = { PROVEN: ['success', 'Done is proven'], UNPROVEN: ['moved', 'Not proven yet'], NO_CRITERIA: ['default', 'No acceptance criteria'] };
const VERDICT = {
  proven: ['success', 'Proven'],
  weak: ['moved', 'Weak'],
  contradicted: ['removed', 'Contradicted'],
  missing: ['removed', 'No evidence'],
};
const HINT = {
  weak: 'Evidence exists but is not conclusive yet (open PR or unchecked link). Merge it or add a passing CI run.',
  contradicted: 'The linked evidence says the opposite (failed run, declined PR or broken link).',
  missing: (id) => `Comment "AC-${id}" with a link to the merged PR, passing CI run or test plan page.`,
};

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [confirmInsert, setConfirmInsert] = useState(false);
  const [insertMessage, setInsertMessage] = useState(null);
  const [inserting, setInserting] = useState(false);
  const load = () => { setData(null); setError(null); return invoke('check').then(setData).catch((e) => setError(String(e?.message || e))); };
  const insertSuggestedCriteria = async () => {
    setInserting(true);
    setInsertMessage(null);
    try {
      const result = await invoke('insertCriteria');
      setInsertMessage(result.message);
      setConfirmInsert(false);
      await load();
    } catch (e) {
      setInsertMessage(String(e?.message || e));
    } finally {
      setInserting(false);
    }
  };
  useEffect(load, []);

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Spinner label="Checking evidence" />;
  const [tone, label] = STATUS[data.status];
  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={tone} isBold>{label}</Lozenge>
        {data.total > 0 && <Text>{data.total - data.missing.length} of {data.total} criteria proven</Text>}
        <Button appearance="subtle" onClick={load}>Re-check</Button>
      </Inline>
      {data.status === 'NO_CRITERIA' && (
        <Stack space="space.100">
          <Text>Add testable bullets under an "Acceptance criteria" heading. For example: “Given a filtered invoice list, when the user exports CSV, then the file contains only matching invoices.”</Text>
          {!confirmInsert && <Button appearance="primary" onClick={() => setConfirmInsert(true)}>Insert suggested criteria</Button>}
          {confirmInsert && (
            <SectionMessage appearance="warning">
              <Stack space="space.100">
                <Text>DoneProof will append 3–5 suggested criteria to this issue description. Review them after insertion and edit anything that does not match the intended behavior.</Text>
                <Inline space="space.100">
                  <Button appearance="primary" isDisabled={inserting} onClick={insertSuggestedCriteria}>{inserting ? 'Inserting…' : 'Confirm and insert'}</Button>
                  <Button appearance="subtle" isDisabled={inserting} onClick={() => setConfirmInsert(false)}>Cancel</Button>
                </Inline>
              </Stack>
            </SectionMessage>
          )}
          {insertMessage && <Text>{insertMessage}</Text>}
        </Stack>
      )}
      {data.results.map((r) => {
        const [vt, vl] = VERDICT[r.verdict];
        const hint = typeof HINT[r.verdict] === 'function' ? HINT[r.verdict](r.id) : HINT[r.verdict];
        return (
          <Stack key={r.id} space="space.050">
            <Inline space="space.100" alignBlock="center">
              <Lozenge appearance={vt}>AC-{r.id} · {vl}</Lozenge>
              <Text>{r.text}</Text>
            </Inline>
            {r.evidence.map((e, i) => (
              <Text key={i}>↳ <Link href={e.link} openNewTab>{e.summary}</Link> · {e.author}</Text>
            ))}
            {hint && <Text>↳ {hint}</Text>}
          </Stack>
        );
      })}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
