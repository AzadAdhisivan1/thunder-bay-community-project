import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// findBy* and waitFor give up after 1 s by default. With 15+ test files running in
// parallel (and in CI) a slow first render can take longer, which made the US-11
// "Saved" check fail now and then. 3 s removes the flakiness without slowing passing tests.
configure({ asyncUtilTimeout: 3000 })
