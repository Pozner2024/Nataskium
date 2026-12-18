import { z } from 'zod'

// Даже перехваченная проба JIT через Function нарушает строгую CSP в браузере.
if (typeof window !== 'undefined') z.config({ jitless: true })
