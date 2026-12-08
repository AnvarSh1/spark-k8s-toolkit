export class LogViewer {
  private container: HTMLElement;
  private source: EventSource | null = null;
  private lines: string[] = [];
  private maxLines: number;
  private autoScroll = true;
  private filterText = '';
  private pre: HTMLPreElement | null = null;

  constructor(container: HTMLElement, maxLines = 5000) {
    this.container = container;
    this.maxLines = maxLines;
  }

  render(): void {
    this.container.innerHTML = `
      <div class="log-viewer">
        <div class="log-toolbar">
          <input type="text" class="log-filter" placeholder="Filter logs..." />
          <label class="log-autoscroll">
            <input type="checkbox" checked /> Auto-scroll
          </label>
          <button class="btn btn-small log-clear">Clear</button>
          <button class="btn btn-small log-copy">Copy</button>
        </div>
        <pre class="log-output"></pre>
        <div class="log-status">Connecting...</div>
      </div>
    `;

    this.pre = this.container.querySelector('.log-output')!;

    this.container.querySelector('.log-filter')!.addEventListener('input', (e) => {
      this.filterText = (e.target as HTMLInputElement).value.toLowerCase();
      this.renderLines();
    });

    this.container.querySelector('.log-autoscroll input')!.addEventListener('change', (e) => {
      this.autoScroll = (e.target as HTMLInputElement).checked;
    });

    this.container.querySelector('.log-clear')!.addEventListener('click', () => {
      this.lines = [];
      this.renderLines();
    });

    this.container.querySelector('.log-copy')!.addEventListener('click', () => {
      const text = this.getVisibleLines().join('\n');
      navigator.clipboard.writeText(text).catch(() => {
        const pre = this.pre!;
        const range = document.createRange();
        range.selectNodeContents(pre);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      });
    });
  }

  connect(runId: string): void {
    this.disconnect();

    const statusEl = this.container.querySelector('.log-status')!;
    statusEl.textContent = 'Connecting...';

    this.source = new EventSource(`/api/runs/${runId}/logs`);

    this.source.onopen = () => {
      statusEl.textContent = 'Streaming';
    };

    this.source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (typeof data === 'string') {
          this.addLine(data);
        } else if (data.error) {
          this.addLine(`[ERROR] ${data.error}`);
        }
      } catch {
        this.addLine(event.data);
      }
    };

    this.source.onerror = () => {
      statusEl.textContent = 'Disconnected';
      this.source?.close();
      this.source = null;
    };
  }

  loadStatic(logs: string): void {
    const statusEl = this.container.querySelector('.log-status');
    if (statusEl) statusEl.textContent = 'Complete (stored)';

    this.lines = logs.split('\n');
    this.renderLines();
  }

  disconnect(): void {
    if (this.source) {
      this.source.close();
      this.source = null;
    }
  }

  private addLine(line: string): void {
    this.lines.push(line);
    if (this.lines.length > this.maxLines) {
      this.lines = this.lines.slice(-this.maxLines);
    }

    if (!this.filterText || line.toLowerCase().includes(this.filterText)) {
      this.appendToOutput(line);
    }
  }

  private appendToOutput(line: string): void {
    if (!this.pre) return;

    const lineEl = document.createElement('span');
    lineEl.className = 'log-line' + getLogLevel(line);
    lineEl.textContent = line + '\n';
    this.pre.appendChild(lineEl);

    if (this.autoScroll) {
      this.pre.scrollTop = this.pre.scrollHeight;
    }
  }

  private renderLines(): void {
    if (!this.pre) return;
    this.pre.innerHTML = '';

    for (const line of this.getVisibleLines()) {
      this.appendToOutput(line);
    }
  }

  private getVisibleLines(): string[] {
    if (!this.filterText) return this.lines;
    return this.lines.filter(l => l.toLowerCase().includes(this.filterText));
  }
}

function getLogLevel(line: string): string {
  if (line.includes(' ERROR ') || line.includes('[ERROR]')) return ' log-error';
  if (line.includes(' WARN ') || line.includes('[WARN]')) return ' log-warn';
  if (line.includes(' INFO ') || line.includes('[INFO]')) return ' log-info';
  return '';
}
