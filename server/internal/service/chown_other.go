//go:build !unix

package service

func chownToUser(path, name string) {}
