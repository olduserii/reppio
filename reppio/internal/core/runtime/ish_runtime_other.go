//go:build !linux || !386

package runtime

func prepareIshRuntime(bool) error { return nil }
