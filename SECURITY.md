# Security Policy

## Local Execution Model

Project Strata runs **offline-first** as a local CLI (`strata`), stdio MCP server (`strata mcp`), and local HTTP/WebSocket sync daemon (`strata dev` / `strata desktop`):

- The sync daemon binds strictly to `127.0.0.1` (loopback only).
- Cross-origin HTTP (`CORS`) and WebSocket `/ws` upgrades allow only local loopback origins (`localhost`, `127.0.0.1`, `[::1]`) or non-browser local CLI callers.
- No telemetry or remote cloud calls are initiated by the daemon, compiler, or Studio frontend.

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `0.1.x` | Yes       |

## Reporting a Vulnerability

Please report security issues privately by opening a **GitHub Security Advisory** (do not disclose exploits in public issues before a fix is released). Include reproduction steps, affected package(s), and impact details.
