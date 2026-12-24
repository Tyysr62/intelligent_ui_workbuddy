import React from 'react'

export function ErrorCard({
  title,
  detail,
  raw,
  rawLabel,
}: {
  title: string
  detail?: string
  raw?: string
  rawLabel: string
}): React.ReactElement {
  return (
    <div className="iui-error" role="alert">
      <div className="iui-error-title">{title}</div>
      {detail ? <div className="iui-error-detail">{detail}</div> : null}
      {raw ? (
        <details>
          <summary>{rawLabel}</summary>
          <pre>{raw}</pre>
        </details>
      ) : null}
    </div>
  )
}

interface BoundaryProps {
  resetKey: string
  title: string
  raw?: string
  rawLabel: string
  children: React.ReactNode
}

interface BoundaryState {
  error: Error | null
}

export class ErrorBoundary extends React.Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error }
  }

  componentDidCatch(error: Error): void {
    if (typeof console !== 'undefined') console.error('[intelligent-ui]', error)
  }

  componentDidUpdate(previous: BoundaryProps): void {
    if (previous.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null })
    }
  }

  render(): React.ReactNode {
    if (this.state.error) {
      return (
        <ErrorCard
          title={this.props.title}
          detail={this.state.error.message}
          raw={this.props.raw}
          rawLabel={this.props.rawLabel}
        />
      )
    }
    return this.props.children
  }
}
