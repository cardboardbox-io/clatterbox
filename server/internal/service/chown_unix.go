//go:build unix

package service

import (
	"os"
	"os/user"
	"strconv"
)

func chownToUser(path, name string) {
	u, err := user.Lookup(name)
	if err != nil {
		return
	}
	uid, _ := strconv.Atoi(u.Uid)
	gid, _ := strconv.Atoi(u.Gid)
	_ = os.Chown(path, uid, gid)
}
