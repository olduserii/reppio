package applekit

import "reppio/internal/core/applekit/internal/env"

// RunningInIsh reports the cached result of iSH host detection.
func RunningInIsh() bool { return env.IsIsh() }
