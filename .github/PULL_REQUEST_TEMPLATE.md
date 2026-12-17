## Summary
Describe what this Pull Request changes and why.

## Related Issue
Closes #(issue number, if applicable)

## Type of Change
- [ ] Bug fix (non-breaking change fixing an issue)
- [ ] New feature (non-breaking change adding functionality)
- [ ] Content / Rules addition (`shared/pf2e/`, battle map, bestiary, spells)
- [ ] Performance / Architecture refactor
- [ ] Documentation / CI / Tooling

## Verification
Describe how you tested your changes:
- [ ] Ran `npm test` — all tests pass
- [ ] Verified syntax with `node --check` on modified files
- [ ] Verified in-browser gameplay / `F3` Debug HUD (if UI or combat changed)

## Mandatory Compliance Checklist
- [ ] All public docs, comments, and UI strings are in clean **English**.
- [ ] `shared/` modules remain strictly isomorphic (zero `node:*` imports, zero DOM globals).
- [ ] 100% **ORC License** compliant — zero Paizo Reserved Material / Product Identity, zero unlicensed fonts or third-party assets, zero secrets.
- [ ] No unrelated third-party VTT brand references introduced.
