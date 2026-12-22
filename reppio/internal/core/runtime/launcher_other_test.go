//go:build !(linux && 386)

package runtime

import "testing"

func TestLauncherFlagNotRegisteredOutsideIshBuild(t *testing.T) {
	if _, err := parseOptions([]string{"--launcher=ish"}); err == nil {
		t.Fatal("parseOptions accepted --launcher outside linux/386 build")
	}
}
