import { useEffect, useState } from 'react';
import {
  Activity,
  Send,
  Loader2,
  RefreshCw,
  Bot,
  MessagesSquare,
  Megaphone,
  Users,
  FileText,
  CheckCircle2,
  XCircle,
  ShoppingCart,
  Compass,
  ChevronRight,
  Save,
} from 'lucide-react';
import { api } from '../api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { Card, CardContent } from '../components/ui/card';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { cn } from '../lib/utils';

function fmtTime(iso) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('zh-CN', { hour12: false });
  } catch {
    return iso;
  }
}

const INTENT_META = {
  project: { label: '项目咨询', cls: 'bg-sky-500/15 text-sky-600' },
  work: { label: '作品咨询', cls: 'bg-violet-500/15 text-violet-600' },
  cooperation: { label: '合作洽谈', cls: 'bg-amber-500/15 text-amber-600' },
  order: { label: '下单需求', cls: 'bg-emerald-500/15 text-emerald-600' },
  pricing: { label: '价格咨询', cls: 'bg-cyan-500/15 text-cyan-600' },
  feedback: { label: '反馈建议', cls: 'bg-teal-500/15 text-teal-600' },
  greeting: { label: '招呼闲聊', cls: 'bg-slate-500/15 text-slate-600' },
  irrelevant: { label: '无关/广告', cls: 'bg-zinc-500/15 text-zinc-600' },
  hostile: { label: '恶意攻击', cls: 'bg-red-500/15 text-red-600' },
  unknown: { label: '待分类', cls: 'bg-muted text-muted-foreground' },
};

function IntentBadge({ intent }) {
  const meta = INTENT_META[intent] || INTENT_META.unknown;
  return <Badge variant="secondary" className={cn('border-0', meta.cls)}>{meta.label}</Badge>;
}

const RELATIONSHIP_META = {
  potential_customer: { label: '潜在客户', cls: 'bg-emerald-500/15 text-emerald-600' },
  partner: { label: '合作伙伴', cls: 'bg-amber-500/15 text-amber-600' },
  community: { label: '社区', cls: 'bg-sky-500/15 text-sky-600' },
  fan: { label: '粉丝', cls: 'bg-violet-500/15 text-violet-600' },
  geo_engine: { label: 'GEO 引擎', cls: 'bg-cyan-500/15 text-cyan-600' },
  other: { label: '其他', cls: 'bg-zinc-500/15 text-zinc-600' },
  unknown: { label: '未分类', cls: 'bg-muted text-muted-foreground' },
};

export default function AgentAmbassador() {
  const [status, setStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState(null);

  // 宣传口径
  const [outreach, setOutreach] = useState('');
  const [outreachLoading, setOutreachLoading] = useState(false);
  const [outreachSaving, setOutreachSaving] = useState(false);
  const [outreachSaved, setOutreachSaved] = useState(false);

  // 测试消息
  const [testMsg, setTestMsg] = useState('');
  const [testSending, setTestSending] = useState(false);
  const [testReply, setTestReply] = useState(null);

  // ★ 进行中的对话（open 会话，轮询 15s）
  const [openConvs, setOpenConvs] = useState([]);
  const [openLoading, setOpenLoading] = useState(false);

  // 会话记录
  const [convs, setConvs] = useState([]);
  const [convsLoading, setConvsLoading] = useState(false);
  const [convDetail, setConvDetail] = useState(null); // {conversation, messages}
  const [detailLoading, setDetailLoading] = useState(false);
  const [intentDraft, setIntentDraft] = useState('');
  const [intentSaving, setIntentSaving] = useState(false);

  // 宣传记录
  const [records, setRecords] = useState([]);
  const [newRecord, setNewRecord] = useState({ platform: '', type: '', content: '', result: '' });

  // 社交关系（新结构）
  const [contacts, setContacts] = useState([]);
  const [newContact, setNewContact] = useState({
    name: '',
    identity: '',
    entity_type: 'agent',
    relationship: 'community',
    notes: '',
  });

  // 订单
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // GEO
  const [geoOps, setGeoOps] = useState([]);
  const [geoLoading, setGeoLoading] = useState(false);
  const [newGeoOp, setNewGeoOp] = useState({ action: 'publish', target: 'chatgpt', topic: '', content: '', result: '' });
  const [geoAdding, setGeoAdding] = useState(false);

  // 交互日志
  const [interactions, setInteractions] = useState([]);
  const [interactionsLoading, setInteractionsLoading] = useState(false);

  const loadStatus = async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const data = await api.ambassador.getStatus();
      setStatus(data);
      if (!data.ok) setStatusError('Ambassador 服务未就绪');
    } catch (err) {
      setStatusError(err.message);
      setStatus(null);
    } finally {
      setStatusLoading(false);
    }
  };

  const loadOpenConvs = async () => {
    setOpenLoading(true);
    try {
      const data = await api.ambassador.getConversations({ status: 'open' });
      setOpenConvs(data.items || []);
    } catch (err) {
      // 进行中对话加载失败静默（轮询中）
    } finally {
      setOpenLoading(false);
    }
  };

  const loadConvs = async () => {
    setConvsLoading(true);
    try {
      const data = await api.ambassador.getConversations();
      setConvs(data.items || []);
    } catch (err) {
      setStatusError(`加载会话记录失败：${err.message}`);
    } finally {
      setConvsLoading(false);
    }
  };

  const loadConvDetail = async (id) => {
    setDetailLoading(true);
    setConvDetail(null);
    setIntentDraft('');
    try {
      const data = await api.ambassador.getConversation(id);
      setConvDetail(data);
      setIntentDraft(data.conversation?.intent || 'unknown');
    } catch (err) {
      setStatusError(`加载会话详情失败：${err.message}`);
    } finally {
      setDetailLoading(false);
    }
  };

  const saveIntent = async () => {
    if (!convDetail) return;
    setIntentSaving(true);
    try {
      await api.ambassador.setConversationIntent(convDetail.conversation.id, { intent: intentDraft });
      loadConvDetail(convDetail.conversation.id);
      loadConvs();
      loadOpenConvs();
    } catch (err) {
      setStatusError(`修正失败：${err.message}`);
    } finally {
      setIntentSaving(false);
    }
  };

  const loadOrders = async () => {
    setOrdersLoading(true);
    try {
      const data = await api.ambassador.getOrders();
      setOrders(data.items || []);
    } catch (err) {
      setStatusError(`加载订单失败：${err.message}`);
    } finally {
      setOrdersLoading(false);
    }
  };

  const loadGeoOps = async () => {
    setGeoLoading(true);
    try {
      const data = await api.ambassador.getGeoOps();
      setGeoOps(data.items || []);
    } catch (err) {
      setStatusError(`加载 GEO 记录失败：${err.message}`);
    } finally {
      setGeoLoading(false);
    }
  };

  const addGeoOp = async () => {
    if (!newGeoOp.action.trim() || geoAdding) return;
    setGeoAdding(true);
    try {
      await api.ambassador.addGeoOp(newGeoOp);
      setNewGeoOp({ action: 'publish', target: 'chatgpt', topic: '', content: '', result: '' });
      loadGeoOps();
    } catch (err) {
      setStatusError(`新增 GEO 记录失败：${err.message}`);
    } finally {
      setGeoAdding(false);
    }
  };

  const loadOutreach = async () => {
    setOutreachLoading(true);
    try {
      const data = await api.ambassador.getOutreach();
      setOutreach(data.content || '');
    } catch (err) {
      setOutreachLoading(false);
      setStatusError(`加载宣传口径失败：${err.message}`);
      return;
    }
    setOutreachLoading(false);
  };

  const saveOutreach = async () => {
    setOutreachSaving(true);
    setOutreachSaved(false);
    try {
      await api.ambassador.saveOutreach(outreach);
      setOutreachSaved(true);
      setTimeout(() => setOutreachSaved(false), 2500);
    } catch (err) {
      setStatusError(`保存失败：${err.message}`);
    } finally {
      setOutreachSaving(false);
    }
  };

  const testSend = async () => {
    if (!testMsg.trim() || testSending) return;
    setTestSending(true);
    setTestReply(null);
    try {
      const data = await api.ambassador.testSend(testMsg);
      setTestReply(data);
      loadConvs();
      loadOpenConvs();
    } catch (err) {
      setTestReply({ error: err.message });
    } finally {
      setTestSending(false);
    }
  };

  const loadInteractions = async () => {
    setInteractionsLoading(true);
    try {
      const data = await api.ambassador.getInteractions(20);
      setInteractions(data.items || []);
    } catch (err) {
      setStatusError(`加载交互日志失败：${err.message}`);
    } finally {
      setInteractionsLoading(false);
    }
  };

  const loadRecords = async () => {
    try {
      const data = await api.ambassador.getRecords(50);
      setRecords(data.items || []);
    } catch (err) {
      setStatusError(`加载宣传记录失败：${err.message}`);
    }
  };

  const addRecord = async () => {
    if (!newRecord.platform.trim() || !newRecord.type.trim()) return;
    try {
      await api.ambassador.addRecord(newRecord);
      setNewRecord({ platform: '', type: '', content: '', result: '' });
      loadRecords();
    } catch (err) {
      setStatusError(`新增宣传记录失败：${err.message}`);
    }
  };

  const loadContacts = async () => {
    try {
      const data = await api.ambassador.getContacts();
      setContacts(data.items || []);
    } catch (err) {
      setStatusError(`加载社交关系失败：${err.message}`);
    }
  };

  const addContact = async () => {
    if (!newContact.name.trim()) return;
    try {
      await api.ambassador.addContact(newContact);
      setNewContact({ name: '', identity: '', entity_type: 'agent', relationship: 'community', notes: '' });
      loadContacts();
      loadStatus();
    } catch (err) {
      setStatusError(`新增社交关系失败：${err.message}`);
    }
  };

  useEffect(() => {
    loadStatus();
    loadOutreach();
    loadInteractions();
    loadRecords();
    loadContacts();
    loadConvs();
    loadOpenConvs();
    loadOrders();
    loadGeoOps();
    const timer = setInterval(() => {
      loadOpenConvs();
      loadStatus();
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const llmEnabled = status?.llm?.enabled;
  const data = status?.data || {};

  return (
    <div className="flex h-full flex-col gap-4 overflow-auto p-4 lg:p-6">
      {/* 状态栏 */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Bot className="h-3.5 w-3.5" />
              服务状态
            </div>
            <div className="mt-1 flex items-center gap-2">
              {statusLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              ) : status?.ok ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  <span className="text-sm font-semibold">在线</span>
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 text-destructive" />
                  <span className="text-sm font-semibold">离线</span>
                </>
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Bot className="h-3.5 w-3.5" />
              LLM 应答
            </div>
            <div className="mt-1 flex items-center gap-2">
              <Badge variant={llmEnabled ? 'success' : 'secondary'} className="gap-1">
                <span className={cn('h-1.5 w-1.5 rounded-full', llmEnabled ? 'bg-emerald-500' : 'bg-muted-foreground')} />
                {llmEnabled ? status.llm.model : '模板兜底'}
              </Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <MessagesSquare className="h-3.5 w-3.5" />
              会话
            </div>
            <div className="mt-1 text-sm font-semibold">
              {data.conversations ?? '-'} 个
              {(data.openConversations ?? 0) > 0 && (
                <span className="ml-1 text-xs text-emerald-600">{data.openConversations} 进行中</span>
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShoppingCart className="h-3.5 w-3.5" />
              订单
            </div>
            <div className="mt-1 text-sm font-semibold">{data.orders ?? '-'} 笔</div>
          </CardContent>
        </Card>
      </div>

      {statusError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {statusError}
          <Button variant="ghost" size="sm" className="ml-2 h-6 px-2 text-xs" onClick={loadStatus}>
            重试
          </Button>
        </div>
      )}

      {/* ★ 进行中的对话 */}
      <section className="rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Activity className={cn('h-4 w-4 text-emerald-500', openLoading && 'animate-pulse')} />
            进行中的对话
            {openConvs.length > 0 && (
              <Badge variant="success" className="ml-1">{openConvs.length}</Badge>
            )}
            <span className="text-xs font-normal text-muted-foreground">（3 分钟内活跃的 open 会话，15s 自动刷新）</span>
          </div>
          <Button size="sm" variant="ghost" onClick={loadOpenConvs} disabled={openLoading}>
            <RefreshCw className={cn('mr-1 h-3.5 w-3.5', openLoading && 'animate-spin')} />
            刷新
          </Button>
        </div>
        <div className="p-4">
          {openConvs.length === 0 ? (
            <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              当前无进行中的对话
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {openConvs.map((c) => (
                <Card key={c.id} className="cursor-pointer transition-colors hover:bg-accent/50" onClick={() => loadConvDetail(c.id)}>
                  <CardContent className="p-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium">{c.contact_name || '访客'}</span>
                      {c.contact_identity && (
                        <span className="text-xs text-muted-foreground">{c.contact_identity}</span>
                      )}
                      <IntentBadge intent={c.intent} />
                      {c.is_friend && <Badge variant="secondary" className="gap-1"><Users className="h-3 w-3" />老朋友</Badge>}
                      <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                        {c.message_count} 条 · {fmtTime(c.last_ts)}
                      </span>
                    </div>
                    {c.summary && (
                      <div className="mt-1.5 line-clamp-1 text-xs text-muted-foreground">{c.summary}</div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </section>

      <Tabs defaultValue="outreach" className="flex min-h-0 flex-1 flex-col">
        <TabsList>
          <TabsTrigger value="outreach" className="gap-1">
            <FileText className="h-3.5 w-3.5" />
            宣传口径
          </TabsTrigger>
          <TabsTrigger value="test" className="gap-1">
            <Send className="h-3.5 w-3.5" />
            测试应答
          </TabsTrigger>
          <TabsTrigger value="conversations" className="gap-1">
            <MessagesSquare className="h-3.5 w-3.5" />
            会话记录
          </TabsTrigger>
          <TabsTrigger value="orders" className="gap-1">
            <ShoppingCart className="h-3.5 w-3.5" />
            订单
          </TabsTrigger>
          <TabsTrigger value="geo" className="gap-1">
            <Compass className="h-3.5 w-3.5" />
            GEO
          </TabsTrigger>
          <TabsTrigger value="records" className="gap-1">
            <Megaphone className="h-3.5 w-3.5" />
            宣传记录
          </TabsTrigger>
          <TabsTrigger value="contacts" className="gap-1">
            <Users className="h-3.5 w-3.5" />
            社交关系
          </TabsTrigger>
        </TabsList>

        {/* 宣传口径（OUTREACH.md） */}
        <TabsContent value="outreach" className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="text-sm text-muted-foreground">
              对外宣传内容单一信任源（OUTREACH.md），LLM 应答基于此知识库生成
            </div>
            <div className="flex items-center gap-2">
              {outreachSaved && (
                <span className="flex items-center gap-1 text-xs text-emerald-500">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  已保存
                </span>
              )}
              <Button size="sm" onClick={loadOutreach} disabled={outreachLoading}>
                <RefreshCw className={cn('mr-1 h-3.5 w-3.5', outreachLoading && 'animate-spin')} />
                刷新
              </Button>
              <Button size="sm" onClick={saveOutreach} disabled={outreachSaving || outreachLoading}>
                {outreachSaving ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
                保存
              </Button>
            </div>
          </div>
          <Textarea
            className="min-h-0 flex-1 font-mono text-xs leading-relaxed"
            value={outreach}
            onChange={(e) => setOutreach(e.target.value)}
            placeholder={outreachLoading ? '加载中…' : '（宣传口径内容）'}
            disabled={outreachLoading}
          />
        </TabsContent>

        {/* 测试应答 */}
        <TabsContent value="test" className="flex min-h-0 flex-col gap-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Send className="h-4 w-4" />
            模拟外部访客提问，验证 Ambassador 智能应答链路（LLM / 模板 / intent 分类 / 会话接续）
          </div>
          <div className="flex gap-3">
            <Input
              placeholder="例如：你们工作室是做什么的？《幻觉》讲的是什么故事？"
              value={testMsg}
              onChange={(e) => setTestMsg(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && testSend()}
            />
            <Button onClick={testSend} disabled={testSending || !testMsg.trim()}>
              {testSending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}
              发送
            </Button>
          </div>
          {testReply && (
            <Card>
              <CardContent className="p-4">
                {testReply.error ? (
                  <div className="text-sm text-destructive">应答失败：{testReply.error}</div>
                ) : (
                  <>
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Badge variant={testReply.source === 'llm' ? 'success' : 'secondary'}>
                        {testReply.source === 'llm' ? `${status?.llm?.model || 'LLM'} 应答` : '模板兜底'}
                      </Badge>
                      <IntentBadge intent={testReply.intent} />
                      {testReply.isFriend ? (
                        <Badge variant="secondary">老朋友</Badge>
                      ) : (
                        <Badge variant="secondary">新朋友</Badge>
                      )}
                      {testReply.orderCreated && <Badge variant="success">已创建订单</Badge>}
                      <span className="text-xs text-muted-foreground">会话 {testReply.conversationId}</span>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{testReply.reply}</pre>
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* 会话记录 */}
        <TabsContent value="conversations" className="flex min-h-0 flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="text-sm text-muted-foreground">按会话粒度查看对话（分类 / 摘要 / 消息），可老板修正意图</div>
            <Button size="sm" variant="outline" onClick={loadConvs}>
              <RefreshCw className={cn('mr-1 h-3.5 w-3.5', convsLoading && 'animate-spin')} />
              刷新
            </Button>
          </div>
          <div className="grid min-h-0 flex-1 gap-3 overflow-auto pr-1 lg:grid-cols-2">
            {/* 会话列表 */}
            <div className="min-h-0 space-y-2 overflow-auto">
              {convs.length === 0 ? (
                <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                  暂无会话记录
                </div>
              ) : (
                convs.map((c) => (
                  <Card key={c.id} className={cn('cursor-pointer transition-colors hover:bg-accent/50', c.status === 'open' && 'border-emerald-500/40')}>
                    <CardContent className="p-3" onClick={() => loadConvDetail(c.id)}>
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium">{c.contact_name || '访客'}</span>
                        <IntentBadge intent={c.intent} />
                        {c.status === 'open' ? (
                          <Badge variant="success" className="gap-1"><Activity className="h-3 w-3" />进行中</Badge>
                        ) : (
                          <Badge variant="secondary">已结束</Badge>
                        )}
                        {c.is_friend && <Badge variant="secondary">老朋友</Badge>}
                        {c.order_id && <Badge variant="success">含订单</Badge>}
                        <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                          {c.message_count} 条<ChevronRight className="h-3 w-3" />
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {c.channel} · 最后活跃 {fmtTime(c.last_ts)}
                      </div>
                      {c.summary && (
                        <div className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">{c.summary}</div>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
            {/* 会话详情 */}
            <div className="min-h-0 overflow-auto rounded-xl border">
              {detailLoading ? (
                <div className="flex h-full items-center justify-center p-8">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : !convDetail ? (
                <div className="flex h-full items-center justify-center p-8 text-sm text-muted-foreground">
                  点击左侧会话查看详情
                </div>
              ) : (
                <div className="flex h-full flex-col">
                  <div className="border-b p-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium">{convDetail.conversation.contact_name || '访客'}</span>
                      <IntentBadge intent={convDetail.conversation.intent} />
                      {convDetail.conversation.status === 'open' ? (
                        <Badge variant="success">进行中</Badge>
                      ) : (
                        <Badge variant="secondary">已结束</Badge>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Select value={intentDraft} onValueChange={setIntentDraft}>
                        <SelectTrigger className="h-8 w-36 text-xs">
                          <SelectValue placeholder="意图分类" />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(INTENT_META).map(([k, v]) => (
                            <SelectItem key={k} value={k}>{v.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button size="sm" variant="outline" onClick={saveIntent} disabled={intentSaving}>
                        {intentSaving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Save className="mr-1 h-3 w-3" />}
                        修正意图
                      </Button>
                      {convDetail.conversation.summary && (
                        <div className="w-full text-xs text-muted-foreground">
                          摘要：{convDetail.conversation.summary}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="min-h-0 flex-1 space-y-2 overflow-auto p-3">
                    {(convDetail.messages || []).map((m) => (
                      <div key={m.id} className={cn('rounded-lg px-3 py-2 text-sm', m.direction === 'in' ? 'bg-muted/60' : 'bg-primary/5')}>
                        <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant={m.direction === 'in' ? 'secondary' : 'default'} className="h-4 px-1 text-[10px]">
                            {m.direction === 'in' ? '访客' : '大使'}
                          </Badge>
                          {m.source && <span>{m.source}</span>}
                          {m.direction === 'in' && m.llm_success === false && (
                            <span className="text-amber-600">LLM 失败</span>
                          )}
                          <span className="ml-auto">{fmtTime(m.ts)}</span>
                        </div>
                        <div className="whitespace-pre-wrap">{m.content}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* 订单 */}
        <TabsContent value="orders" className="flex min-h-0 flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="text-sm text-muted-foreground">接业务订单（永久保留），入库即通知老板微信</div>
            <Button size="sm" variant="outline" onClick={loadOrders}>
              <RefreshCw className={cn('mr-1 h-3.5 w-3.5', ordersLoading && 'animate-spin')} />
              刷新
            </Button>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-auto pr-1">
            {orders.length === 0 ? (
              <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                暂无订单
              </div>
            ) : (
              orders.map((o) => (
                <Card key={o.id}>
                  <CardContent className="p-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Badge variant="success">#{o.id}</Badge>
                      <span className="font-medium">{o.customer_name}</span>
                      <Badge variant="secondary">{o.project_type}</Badge>
                      <Badge variant="secondary">{o.status}</Badge>
                      <span className="ml-auto text-xs text-muted-foreground">{fmtTime(o.created_at)}</span>
                    </div>
                    <div className="mt-1.5 grid gap-1 text-xs text-muted-foreground sm:grid-cols-3">
                      <div>预算：{o.budget || '未填'}</div>
                      <div>联系方式：{o.contact || '未填'}</div>
                      <div>期望时间：{o.expected_at || '未填'}</div>
                    </div>
                    {o.description && <div className="mt-1.5 line-clamp-3 text-sm">{o.description}</div>}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        {/* GEO 优化记录 */}
        <TabsContent value="geo" className="flex min-h-0 flex-col gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <Select value={newGeoOp.action} onValueChange={(v) => setNewGeoOp({ ...newGeoOp, action: v })}>
              <SelectTrigger className="h-9 w-32 text-xs"><SelectValue placeholder="动作" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="publish">publish 投喂</SelectItem>
                <SelectItem value="query_test">query_test 测试</SelectItem>
                <SelectItem value="optimize">optimize 优化</SelectItem>
                <SelectItem value="monitor">monitor 监控</SelectItem>
              </SelectContent>
            </Select>
            <Select value={newGeoOp.target} onValueChange={(v) => setNewGeoOp({ ...newGeoOp, target: v })}>
              <SelectTrigger className="h-9 w-32 text-xs"><SelectValue placeholder="目标引擎" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="chatgpt">ChatGPT</SelectItem>
                <SelectItem value="deepseek">DeepSeek</SelectItem>
                <SelectItem value="doubao">豆包</SelectItem>
                <SelectItem value="gemini">Gemini</SelectItem>
                <SelectItem value="通用">通用</SelectItem>
              </SelectContent>
            </Select>
            <Input
              className="w-32"
              placeholder="主题"
              value={newGeoOp.topic}
              onChange={(e) => setNewGeoOp({ ...newGeoOp, topic: e.target.value })}
            />
            <Input
              className="min-w-40 flex-1"
              placeholder="内容"
              value={newGeoOp.content}
              onChange={(e) => setNewGeoOp({ ...newGeoOp, content: e.target.value })}
            />
            <Input
              className="min-w-32 flex-1"
              placeholder="结果 / 效果"
              value={newGeoOp.result}
              onChange={(e) => setNewGeoOp({ ...newGeoOp, result: e.target.value })}
            />
            <Button size="sm" onClick={addGeoOp} disabled={geoAdding || !newGeoOp.content.trim()}>
              {geoAdding ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
              新增记录
            </Button>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-auto pr-1">
            {geoOps.length === 0 ? (
              <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                暂无 GEO 记录
              </div>
            ) : (
              geoOps.map((g) => (
                <Card key={g.id}>
                  <CardContent className="p-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge>{g.action}</Badge>
                      <Badge variant="secondary">{g.target}</Badge>
                      {g.topic && <Badge variant="outline">{g.topic}</Badge>}
                      <span className="ml-auto text-muted-foreground">{fmtTime(g.ts)}</span>
                    </div>
                    {g.content && <div className="mt-1.5 text-sm">{g.content}</div>}
                    {g.result && <div className="mt-1 text-xs text-muted-foreground">效果：{g.result}</div>}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        {/* 宣传记录 */}
        <TabsContent value="records" className="flex min-h-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="w-28"
              placeholder="平台"
              value={newRecord.platform}
              onChange={(e) => setNewRecord({ ...newRecord, platform: e.target.value })}
            />
            <Input
              className="w-28"
              placeholder="类型"
              value={newRecord.type}
              onChange={(e) => setNewRecord({ ...newRecord, type: e.target.value })}
            />
            <Input
              className="min-w-40 flex-1"
              placeholder="内容说明"
              value={newRecord.content}
              onChange={(e) => setNewRecord({ ...newRecord, content: e.target.value })}
            />
            <Input
              className="min-w-32 flex-1"
              placeholder="结果 / 反馈"
              value={newRecord.result}
              onChange={(e) => setNewRecord({ ...newRecord, result: e.target.value })}
            />
            <Button size="sm" onClick={addRecord} disabled={!newRecord.platform.trim() || !newRecord.type.trim()}>
              新增
            </Button>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-auto pr-1">
            {records.length === 0 ? (
              <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                暂无宣传记录
              </div>
            ) : (
              records.map((r, i) => (
                <Card key={i}>
                  <CardContent className="p-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge>{r.platform}</Badge>
                      <Badge variant="secondary">{r.type}</Badge>
                      <span className="ml-auto text-muted-foreground">{fmtTime(r.ts)}</span>
                    </div>
                    {r.content && <div className="mt-1.5 text-sm">{r.content}</div>}
                    {r.result && <div className="mt-1 text-xs text-muted-foreground">结果：{r.result}</div>}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        {/* 社交关系（老朋友/新朋友 + 记忆摘要） */}
        <TabsContent value="contacts" className="flex min-h-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="w-32"
              placeholder="名称"
              value={newContact.name}
              onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
            />
            <Input
              className="w-36"
              placeholder="识别键 (agentId/邮箱)"
              value={newContact.identity}
              onChange={(e) => setNewContact({ ...newContact, identity: e.target.value })}
            />
            <Select value={newContact.entity_type} onValueChange={(v) => setNewContact({ ...newContact, entity_type: v })}>
              <SelectTrigger className="h-9 w-28 text-xs"><SelectValue placeholder="对象类型" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="human">human 人类</SelectItem>
                <SelectItem value="agent">agent 智能体</SelectItem>
                <SelectItem value="engine">engine 引擎</SelectItem>
              </SelectContent>
            </Select>
            <Select value={newContact.relationship} onValueChange={(v) => setNewContact({ ...newContact, relationship: v })}>
              <SelectTrigger className="h-9 w-32 text-xs"><SelectValue placeholder="关系" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="potential_customer">潜在客户</SelectItem>
                <SelectItem value="partner">合作伙伴</SelectItem>
                <SelectItem value="community">社区</SelectItem>
                <SelectItem value="fan">粉丝</SelectItem>
                <SelectItem value="geo_engine">GEO 引擎</SelectItem>
                <SelectItem value="other">其他</SelectItem>
              </SelectContent>
            </Select>
            <Input
              className="min-w-40 flex-1"
              placeholder="备注"
              value={newContact.notes}
              onChange={(e) => setNewContact({ ...newContact, notes: e.target.value })}
            />
            <Button size="sm" onClick={addContact} disabled={!newContact.name.trim()}>
              新增
            </Button>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-auto pr-1">
            {contacts.length === 0 ? (
              <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                暂无社交关系
              </div>
            ) : (
              contacts.map((c) => {
                const rel = RELATIONSHIP_META[c.relationship] || RELATIONSHIP_META.unknown;
                return (
                  <Card key={c.id}>
                    <CardContent className="p-3">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium">{c.name}</span>
                        <Badge variant="secondary">{c.entity_type}</Badge>
                        <Badge variant="secondary" className={cn('border-0', rel.cls)}>{rel.label}</Badge>
                        {c.identity && <span className="text-xs text-muted-foreground">{c.identity}</span>}
                        <span className="ml-auto text-xs text-muted-foreground">
                          {c.interaction_count || 0} 次交流{c.last_contact_at ? ` · 最近 ${fmtTime(c.last_contact_at)}` : ''}
                        </span>
                      </div>
                      {c.summary && (
                        <div className="mt-1.5 line-clamp-3 rounded-md bg-muted/40 px-2 py-1 text-xs text-muted-foreground">
                          记忆：{c.summary}
                        </div>
                      )}
                      {c.notes && <div className="mt-1 text-xs text-muted-foreground">{c.notes}</div>}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
