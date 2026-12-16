package main

import (
	"bytes"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

func main() {
	var cnt int
	filepath.Walk(".", func(path string, info fs.FileInfo, err error) error {
		if !strings.HasSuffix(path, ".md") || strings.HasPrefix(filepath.Base(path), "_") || strings.Contains(path, "node_modules/") || strings.Contains(path, "version-v1.0") || strings.HasSuffix(path, "introduction.md") || strings.HasSuffix(path, "README.md") {
			return nil
		}
		data, err := os.ReadFile(path)
		if err != nil {
			fmt.Printf("readfile %s err %v\n", path, err)
			return nil
		}
		if !strings.Contains(string(data), "](../") {
			return nil
		}
		targetDir := filepath.Dir(path)
		buff := bytes.NewBuffer(data)
		for {
			line, err := buff.ReadString('\n')
			if err != nil {
				break
			}
			sections := strings.Split(line, "](")
			if len(sections) <= 1 {
				continue
			}

			for idx, s := range sections {
				if idx < 1 {
					continue
				}
				if strings.HasPrefix(s, "http://") || strings.HasPrefix(s, "https://") || strings.HasPrefix(s, "#") || strings.HasPrefix(s, "/blog") || strings.HasPrefix(s, "/img") || strings.HasPrefix(s, "/zh/blog") || strings.HasPrefix(s, "/release-notes/") || strings.HasPrefix(s, "/upgrade-guides/") || strings.HasPrefix(s, "/docs/") || isSectionLink(s) {
					continue
				}
				d := strings.Index(s, ")")
				subStr := s[:d]
				targetFilePath := filepath.Clean(targetDir + "/" + subStr)

				targetFilePath = trimSuffix(targetFilePath, "#")
				targetFilePath = trimSuffix(targetFilePath, "?")

				if _, err = os.Stat(targetFilePath); err == nil {
					continue
				}
				if _, err = os.Stat(targetFilePath + ".md"); err == nil {
					continue
				}
				if _, err = os.Stat(targetFilePath + ".mdx"); err == nil {
					continue
				}
				fmt.Println("file:", path, "refer to a non-existent doc:", subStr, "search path:", targetFilePath)
				if strings.Contains(targetFilePath, "reference/addons/") || isGeneratedReference(targetFilePath) {
					continue
				}
				os.Exit(1)
			}
		}
		cnt++
		return nil
	})
	fmt.Printf("%d total files checked\n", cnt)
}

func trimSuffix(s string, targetChar string) string {
	ss := strings.LastIndex(s, targetChar)
	if ss != -1 {
		return s[:ss]
	}
	return s
}

// sections are the docs plugins other than core, each served at its own route base path in
// docusaurus.config.js. The checker resolves links against files only, so it skips links into
// them and leaves those to the Docusaurus build, which fails on a broken link (onBrokenLinks).
var sections = []string{"/workflow/", "/velaux/", "/terraform/", "/addons/", "/cluster-gateway/", "/prism/", "/cluster-infrastructure/"}

func isSectionLink(s string) bool {
	for _, p := range sections {
		if strings.HasPrefix(s, p) {
			return true
		}
	}
	return false
}

// isGeneratedReference says whether a path is under the definition or provider reference that
// scripts/definition-reference.js writes at build time (gitignored), so it is not in a checkout;
// the Docusaurus build checks those links.
func isGeneratedReference(path string) bool {
	p := filepath.ToSlash(path)
	return strings.Contains(p, "/reference/definitions/") || strings.HasSuffix(p, "/reference/definitions") ||
		strings.Contains(p, "/reference/providers/") || strings.HasSuffix(p, "/reference/providers")
}
