// Package main runs plugin/server.star outside Meridian, to test it without
// installing or approving the plugin. It imitates only what the script uses.
package main

import (
	"fmt"
	"os"

	"go.starlark.net/lib/json"
	"go.starlark.net/starlark"
	"go.starlark.net/starlarkstruct"
	"go.starlark.net/syntax"
)

// maxSteps is Meridian's limit for one tool call.
const maxSteps = 20_000_000

// kbCall answers kb.call: JSON arguments in, JSON result out.
type kbCall func(tool, args string) (string, error)

type registered struct {
	impl   starlark.Callable
	writes bool
	atlas  bool
}

type plugin struct {
	tools   map[string]registered
	exports map[string]registered
	steps   uint64 // of the last call
}

func loadPlugin(path string, settings map[string]int, call kbCall) (*plugin, error) {
	src, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	p := &plugin{
		tools:   map[string]registered{},
		exports: map[string]registered{},
	}
	register := func(label string, target map[string]registered) *starlark.Builtin {
		return starlark.NewBuiltin(label, func(_ *starlark.Thread, b *starlark.Builtin, args starlark.Tuple, kwargs []starlark.Tuple) (starlark.Value, error) {
			var name, desc string
			var impl starlark.Callable
			var params *starlark.Dict
			var writes, atlas bool
			err := starlark.UnpackArgs(b.Name(), args, kwargs, "name", &name, "impl", &impl, "description", &desc, "params?", &params, "writes?", &writes, "atlas?", &atlas)
			if err == nil {
				target[name] = registered{impl: impl, writes: writes, atlas: atlas}
			}
			return starlark.None, err
		})
	}
	kb := starlark.NewBuiltin("kb.call", func(th *starlark.Thread, _ *starlark.Builtin, args starlark.Tuple, kwargs []starlark.Tuple) (starlark.Value, error) {
		d := starlark.NewDict(len(kwargs))
		for _, kv := range kwargs {
			if err := d.SetKey(kv[0], kv[1]); err != nil {
				return nil, err
			}
		}
		in, err := encode(th, d)
		if err != nil {
			return nil, err
		}
		tool, _ := starlark.AsString(args[0])
		out, err := call(tool, in)
		if err != nil {
			return nil, err
		}
		return decode(th, out)
	})
	set := starlark.NewDict(len(settings))
	for k, v := range settings {
		set.SetKey(starlark.String(k), starlark.MakeInt(v))
	}
	env := starlark.StringDict{
		"tool":     register("tool", p.tools),
		"export":   register("export", p.exports),
		"settings": set,
		"json":     json.Module,
		"kb":       starlarkstruct.FromStringDict(starlarkstruct.Default, starlark.StringDict{"call": kb}),
	}
	_, err = starlark.ExecFileOptions(&syntax.FileOptions{}, &starlark.Thread{Name: "load"}, path, src, env)
	return p, err
}

func (p *plugin) call(tool, args string) (string, error) {
	r, ok := p.tools[tool]
	if !ok {
		return "", fmt.Errorf("unknown tool %q", tool)
	}
	return p.invoke(tool, r.impl, args)
}

func (p *plugin) callExport(name, args string) (string, error) {
	r, ok := p.exports[name]
	if !ok {
		return "", fmt.Errorf("unknown export %q", name)
	}
	return p.invoke(name, r.impl, args)
}

func (p *plugin) invoke(name string, impl starlark.Callable, args string) (string, error) {
	th := &starlark.Thread{Name: name}
	th.SetMaxExecutionSteps(maxSteps)
	in, err := decode(th, args)
	if err != nil {
		return "", err
	}
	out, err := starlark.Call(th, impl, starlark.Tuple{in}, nil)
	p.steps = th.ExecutionSteps()
	if err != nil {
		return "", err
	}
	return encode(th, out)
}

func encode(th *starlark.Thread, v starlark.Value) (string, error) {
	out, err := starlark.Call(th, json.Module.Members["encode"], starlark.Tuple{v}, nil)
	if err != nil {
		return "", err
	}
	return string(out.(starlark.String)), nil
}

func decode(th *starlark.Thread, s string) (starlark.Value, error) {
	return starlark.Call(th, json.Module.Members["decode"], starlark.Tuple{starlark.String(s)}, nil)
}
