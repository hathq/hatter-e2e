// Requirements are not coverage labels: every mapped assertion must have actually passed.
export function validateRequirements(document, scenario) {
  const actions = new Set(scenario.steps.flatMap(step => step.actions))
  const ids = new Set()
  if (document?.schema !== 'hatter://acceptance/requirements/v1'
    || !Array.isArray(document.requirements) || !document.requirements.length) invalid()
  // Additive policy metadata does not reinterpret historical v1 documents.
  if (document.evidencePolicy !== undefined) validateEvidencePolicy(document.evidencePolicy)
  for (const requirement of document.requirements) {
    if (!/^[a-z][a-z-]+$/u.test(requirement.id) || ids.has(requirement.id)
      || typeof requirement.expectation !== 'string' || !requirement.expectation
      || !Array.isArray(requirement.actions)
      || (requirement.implementationGap !== undefined &&
        (typeof requirement.implementationGap !== 'string' || !requirement.implementationGap.trim()))
      || (!requirement.actions.length && !requirement.implementationGap)
      || new Set(requirement.actions).size !== requirement.actions.length
      || requirement.actions.some(action => !actions.has(action))) invalid()
    ids.add(requirement.id)
  }
  for (const requirement of document.requirements) {
    if (requirement.relatedRequirements !== undefined
      && (!Array.isArray(requirement.relatedRequirements)
        || !requirement.relatedRequirements.length
        || new Set(requirement.relatedRequirements).size !== requirement.relatedRequirements.length
        || requirement.relatedRequirements.some(id => id === requirement.id || !ids.has(id)))) invalid()
  }
  return document.requirements
}

function validateEvidencePolicy(policy) {
  const text = value => typeof value === 'string' && value.trim().length > 0
  const groups = ['requirements', 'harness', 'product', 'dependencies', 'model']
  if (policy?.version !== 1
    || !['recording', 'updates', 'installerSelection', 'modelAcceptance', 'stopping'].every(key => text(policy[key]))
    || !policy.identities || typeof policy.identities !== 'object'
    || Object.keys(policy.identities).sort().join(',') !== [...groups].sort().join(',')) invalid()
  for (const group of groups) {
    const fields = policy.identities[group]
    if (!Array.isArray(fields) || !fields.length || !fields.every(text)
      || new Set(fields).size !== fields.length) invalid()
  }
  const baseline = policy.publishedBaseline
  if (!baseline || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(baseline.repository)
    || !/^[0-9a-f]{40}$/u.test(baseline.commit)
    || !/^\d+\.\d+\.\d+$/u.test(baseline.version)
    || baseline.recordPath !== `versions/v${baseline.version}.json`
    || baseline.manifestUrl !== `https://github.com/${baseline.repository}/releases/download/v${baseline.version}/release-manifest.json`
    || !/^[0-9a-f]{64}$/u.test(baseline.manifestSha256)
    || baseline.scope !== 'published-baseline-only') invalid()
}
export function evaluateRequirements(requirements, results) {
  const passed = new Set(results.flatMap(result => result.passedActions))
  const failed = new Set(results.flatMap(result => result.failedAction ? [result.failedAction] : []))
  return requirements.map(requirement => ({ ...requirement,
    status: requirement.implementationGap ? 'unimplemented'
      : requirement.actions.some(action => failed.has(action)) ? 'failed'
      : requirement.actions.every(action => passed.has(action)) ? 'passed' : 'not-run' }))
}
export function assertReleaseEligible(requirements, results) {
  const evaluated = evaluateRequirements(requirements, results)
  if (evaluated.some(requirement => requirement.status !== 'passed')
    || results.some(result => result.status !== 'passed')) {
    throw new Error('hatter-e2e-release-requirements-incomplete')
  }
  return evaluated
}
function invalid() { throw new Error('hatter-e2e-release-requirements-invalid') }
