//go:build !unix && !windows

package runtime

import "io"

func enableConsoleAnsi(io.Writer) bool {
	return true
}

func terminalWidth(io.Writer) int {
	return 0
}
