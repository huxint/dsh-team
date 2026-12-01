import { TeamPresence, type TeamPresenceProps } from '../../src/client/TeamPresence.tsx'
import './chat-preview.css'

interface NativeToolRow {
  readonly id: string
  readonly tool: string
  readonly title: string
  readonly detail: string
  readonly state: 'done' | 'running'
}

export function ChatPreview(props: Omit<TeamPresenceProps, 'sessionId'> & { onWorld: () => void; english: boolean }) {
  const { onWorld, english, ...teamProps } = props
  const rows: readonly NativeToolRow[] = english
    ? [
      { id: 'subagent', tool: 'subagent', title: 'Started continuable agent Atlas', detail: 'Review native dsh 0.2.2 projection bindings & client entry', state: 'done' },
      { id: 'team_task_create', tool: 'team_task_create', title: 'Task #2 · Redesign Tideline Atelier', detail: 'Owner: Nova · Scope: src/client/world/**', state: 'done' },
      { id: 'send_message', tool: 'send_message', title: 'Message → Nova', detail: 'Sync the 3D Task Wall columns with native agentTeam.tasks', state: 'running' },
    ]
    : [
      { id: 'subagent', tool: 'subagent', title: '已拉起常驻子代理 Atlas', detail: '梳理 dsh 0.2.2 原生 projection 与客户端接入边界', state: 'done' },
      { id: 'team_task_create', tool: 'team_task_create', title: '共享任务 #2 · 重构潮汐工坊岛', detail: '负责人：Nova · 写入范围：src/client/world/**', state: 'done' },
      { id: 'send_message', tool: 'send_message', title: '发送消息 → Nova', detail: '请把工坊北墙 3D 任务看板直接映射到原生 agentTeam.tasks。', state: 'running' },
    ]

  return (
    <main className="chat-preview">
      <header className="chat-preview-header">
        <div className="chat-preview-title">
          <span>{english ? 'Tideline Atelier · dsh 0.2.2 upgrade' : '潮汐工坊岛 · dsh 0.2.2 适配'}</span>
          <TeamPresence {...teamProps} sessionId="leader-1" />
        </div>
        <nav className="chat-preview-tabs">
          <span aria-current="page">{english ? 'Chat' : '对话'}</span>
          <span>{english ? 'Trajectory' : '轨迹'}</span>
          <button type="button" onClick={onWorld}>{english ? 'Tiny world' : '微型世界'}</button>
        </nav>
      </header>
      <div className="chat-preview-scroll">
        <div className="chat-preview-transcript">
          <p className="chat-preview-user">
            {english
              ? 'Upgrade the plugin for dsh 0.2.2 native Agent Teams and redesign the voxel collaboration island.'
              : '更新仓库适配最新版本的 dsh 原生 Agent Teams，同时重构和设计这个体素世界。'}
          </p>
          <div className="chat-preview-answer">
            <span className="chat-preview-mark" aria-hidden>✳</span>
            <div>
              <p>
                {english
                  ? 'Native Agent Teams mode is active. Atlas is handling the projection bindings, Nova is redesigning Tideline Atelier, and Orion and Vega are handling tests and docs.'
                  : '已开启原生 Agent Teams 模式：Atlas 负责原生 projection 接入，Nova 重构潮汐工坊岛，Orion 与 Vega 同步测试和文档。'}
              </p>
              <div className="chat-preview-tools">
                {rows.map(row => (
                  <div key={row.id} className="chat-preview-tool" data-native-tool={row.tool} data-state={row.state}>
                    <span className="chat-preview-tool-dot" aria-hidden />
                    <div className="chat-preview-tool-copy">
                      <div className="chat-preview-tool-head">
                        <code>{row.tool}</code>
                        <strong>{row.title}</strong>
                      </div>
                      <p>{row.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <footer className="chat-preview-composer">
        <div className="chat-preview-input">
          <textarea aria-label={english ? 'Message' : '消息'} placeholder={english ? 'Message the main session…' : '继续和主会话聊…'} />
          <div><span>＋</span><span>DeepSeek</span><button type="button" aria-label={english ? 'Send' : '发送'}>↑</button></div>
        </div>
      </footer>
    </main>
  )
}
