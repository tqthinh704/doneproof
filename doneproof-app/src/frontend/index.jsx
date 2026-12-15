import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Text, Stack, Inline, Lozenge, Link, Button, Heading, SectionMessage, Spinner } from '@forge/react';
import { invoke, rovo } from '@forge/bridge';

const STATUS = {
  PROVEN: ['success', 'Positive evidence for all criteria'],
  UNPROVEN: ['moved', 'Not proven yet'],
  PARTIAL: ['moved', 'Partial review'],
  NO_CRITERIA: ['default', 'No acceptance criteria'],
};
const VERDICT = {
  proven: ['success', 'Proven'],
  weak: ['moved', 'Weak'],
  contradicted: ['removed', 'Contradicted'],
  missing: ['removed', 'No evidence'],
};
const HINT = {
  weak: 'Check access or attach a result that demonstrates this criterion.',
  contradicted: 'Resolve the negative result and attach the current check.',
};

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [confirmInsert, setConfirmInsert] = useState(false);
  const [insertMessage, setInsertMessage] = useState(null);
  const [inserting, setInserting] = useState(false);
  const [rovoError, setRovoError] = useState(null);
  const load = async () => {
    setData(null);
    setError(null);
    setRovoError(null);
    setConfirmInsert(false);
    try {
      const result = await invoke('check');
      if (STATUS[result.status]) setData(result);
      else setError(result.message || 'DoneProof received an unexpected response. Try checking again.');
    } catch {
      setError('DoneProof could not load. Check your Jira access, then re-check.');
    }
  };
  const openReviewer = async () => {
    setRovoError(null);
    try {
      if (!await rovo.isEnabled()) {
        setRovoError('Rovo is unavailable on this site. You can still review the evidence in Jira.');
        return;
      }
      await rovo.open({
        type: 'forge', agentName: 'DoneProof Reviewer', agentKey: 'doneproof-agent',
        prompt: `Review ${data.key} and cite the evidence for each acceptance criterion.`,
      });
    } catch {
      setRovoError(`Open Ask Rovo and select DoneProof Reviewer to review ${data.key}.`);
    }
  };
  const insertSuggestedCriteria = async () => {
    setInserting(true);
    setInsertMessage(null);
    try {
      const result = await invoke('insertCriteria', { draftVersion: data.draftVersion });
      setInsertMessage(result.message);
      if (result.status === 'error') return;
      setConfirmInsert(false);
      await load();
    } catch {
      setInsertMessage('DoneProof could not confirm the update. Re-check the issue before trying again.');
    } finally {
      setInserting(false);
    }
  };
  useEffect(() => { void load(); }, []);

  if (error) return (
    <Stack space="space.100">
      <SectionMessage appearance="error" title="Evidence review unavailable"><Text>{error}</Text></SectionMessage>
      {insertMessage && <Text>{insertMessage}</Text>}
      <Button appearance="subtle" onClick={load}>Try again</Button>
    </Stack>
  );
  if (!data) return (
    <Inline alignBlock="center" space="space.100">
      <Spinner label="Checking acceptance criteria and evidence" />
      <Text>Checking acceptance criteria and evidence…</Text>
    </Inline>
  );
  const [tone, label] = STATUS[data.status];
  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={tone} isBold>{label}</Lozenge>
        {data.total > 0 && <Text>{data.results.length - data.missing.length} of {data.total} criteria with positive provider signals</Text>}
        <Button appearance="subtle" isDisabled={inserting} onClick={() => { setInsertMessage(null); void load(); }}>Re-check</Button>
      </Inline>
      {insertMessage && <Text>{insertMessage}</Text>}
      {rovoError && <SectionMessage appearance="warning"><Text>{rovoError}</Text></SectionMessage>}
      {data.status === 'PARTIAL' && (
        <SectionMessage appearance="warning" title="Some evidence could not be reviewed">
          <Stack space="space.050">
            {data.commentWarning && <Text>{data.commentWarning}</Text>}
            {data.legacyWarning && <Text>{data.legacyWarning}</Text>}
            {data.results.some((row) => row.ambiguousId) && <Text>Some criteria share a tag. Give each criterion distinct text before adding evidence.</Text>}
            {data.omittedCriteria > 0 && <Text>{data.omittedCriteria} criteria exceed the panel review limit.</Text>}
            {data.inspectionLimited && <Text>Some links exceed the provider lookup limit.</Text>}
            {data.lookupIncomplete && <Text>Some sources could not be verified. See the linked item details below.</Text>}
            {data.results.some((row) => row.omittedEvidence > 0) && <Text>Some evidence links exceed the display limit.</Text>}
          </Stack>
        </SectionMessage>
      )}
      {data.total > 0 && (
        <Stack space="space.050">
          <Text>Provider signals show what each linked item reports. Ask Rovo whether it covers the criterion.</Text>
          <Text>To attach evidence, copy the criterion tag below and put it before the evidence URL on the same line in a comment.</Text>
          <Inline><Button appearance="primary" onClick={openReviewer}>Review with Rovo</Button></Inline>
        </Stack>
      )}
      {data.status === 'NO_CRITERIA' && (
        <Stack space="space.100">
          <Text>Add an Acceptance criteria heading followed by testable bullets, numbered items, scenarios, or a table.</Text>
          {!confirmInsert && <Button appearance="primary" onClick={() => setConfirmInsert(true)}>Preview suggested criteria</Button>}
          {confirmInsert && (
            <SectionMessage appearance="warning">
              <Stack space="space.100">
                <Text>Review the suggestions before appending them to this issue description.</Text>
                {data.draft.split('\n').slice(1).map((line) => <Text key={line}>{line}</Text>)}
                <Inline space="space.100">
                  <Button appearance="primary" isDisabled={inserting} onClick={insertSuggestedCriteria}>{inserting ? 'Inserting…' : 'Confirm and insert'}</Button>
                  <Button appearance="subtle" isDisabled={inserting} onClick={() => setConfirmInsert(false)}>Cancel</Button>
                </Inline>
              </Stack>
            </SectionMessage>
          )}
        </Stack>
      )}
      {data.results.map((r, index) => {
        const [vt, vl] = VERDICT[r.verdict];
        const hint = HINT[r.verdict];
        return (
          <Stack key={r.ambiguousId ? `${r.id}-${index}` : r.id} space="space.050">
            <Inline space="space.100" alignBlock="center">
              <Heading size="small">{r.id}</Heading>
              <Lozenge appearance={vt}>{vl}</Lozenge>
            </Inline>
            <Text>{r.text}</Text>
            <Text>{r.reason}</Text>
            {r.evidence.map((e) => (
              <Text key={e.link}><Link href={e.link} openNewTab>{e.summary}</Link>{e.author && ` · ${e.author}`}</Text>
            ))}
            {r.omittedEvidence > 0 && <Text>{r.omittedEvidence} additional links in the issue comments.</Text>}
            {hint && <Text>{hint}</Text>}
          </Stack>
        );
      })}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
