/**
 * react-query hooks — 统一数据获取
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';

export const qk = {
  dashboard: ['dashboard'],
  agents: ['agents'],
  agent: (id) => ['agents', id],
  tasks: (status) => ['tasks', status || 'all'],
  task: (id) => ['tasks', id],
  dataTree: (root) => ['data', 'tree', root || '/'],
  dataFile: (path) => ['data', 'file', path],
  dataSearch: (q) => ['data', 'search', q],
  dataStats: ['data', 'stats'],
  writer: {
    skills: ['writer', 'skills'],
    characters: ['writer', 'characters'],
    character: (name) => ['writer', 'characters', name],
    characterTimeline: (name) => ['writer', 'characters', name, 'timeline'],
    outline: ['writer', 'outline'],
    chapters: ['writer', 'chapters'],
    chapter: (file) => ['writer', 'chapters', file],
    notes: ['writer', 'notes'],
    benchmarks: ['writer', 'benchmarks'],
    worldbuilding: ['writer', 'worldbuilding'],
    tracking: ['writer', 'tracking'],
    feedback: (chapter) => ['writer', 'feedback', chapter || 'all'],
    impact: (q) => ['writer', 'impact', q],
    quality: ['writer', 'quality'],
  },
};

/** Dashboard 概览（轮询 5s） */
export function useDashboard(refetchInterval = 5000) {
  return useQuery({
    queryKey: qk.dashboard,
    queryFn: () => api.getDashboard(),
    refetchInterval,
  });
}

/** Agent 列表 */
export function useAgents(refetchInterval = 10000) {
  return useQuery({
    queryKey: qk.agents,
    queryFn: () => api.getAgents(),
    refetchInterval,
  });
}

/** 单个 Agent */
export function useAgent(id) {
  return useQuery({
    queryKey: qk.agent(id),
    queryFn: () => api.getAgent(id),
    enabled: !!id,
  });
}

/** 任务列表 */
export function useTasks(status, refetchInterval = 5000) {
  return useQuery({
    queryKey: qk.tasks(status),
    queryFn: () => api.getTasks(status),
    refetchInterval,
  });
}

/** 单个任务 */
export function useTask(id, refetchInterval = 3000) {
  return useQuery({
    queryKey: qk.task(id),
    queryFn: () => api.getTask(id),
    enabled: !!id,
    refetchInterval,
  });
}

/** 数据文件树 */
export function useDataTree(root, depth = 6) {
  return useQuery({
    queryKey: qk.dataTree(root),
    queryFn: () => api.getDataTree(root, depth),
    staleTime: 30_000,
  });
}

/** 数据文件内容 */
export function useDataFile(relPath, enabled = true) {
  return useQuery({
    queryKey: qk.dataFile(relPath),
    queryFn: () => api.getDataFile(relPath),
    enabled: !!relPath && enabled,
    staleTime: 15_000,
  });
}

/** 保存文件 */
export function useSaveDataFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, content }) => api.saveDataFile(path, content),
    onSuccess: (_data, { path }) => {
      qc.invalidateQueries({ queryKey: qk.dataFile(path) });
      qc.invalidateQueries({ queryKey: qk.dataTree });
      qc.invalidateQueries({ queryKey: qk.dashboard });
    },
  });
}

/** 产物统计 */
export function useDataStats(refetchInterval = 30000) {
  return useQuery({
    queryKey: qk.dataStats,
    queryFn: () => api.getDataStats(),
    refetchInterval,
  });
}

/** 搜索 */
export function useDataSearch(q, enabled = false) {
  return useQuery({
    queryKey: qk.dataSearch(q),
    queryFn: () => api.searchData(q),
    enabled: enabled && !!q,
  });
}

// ==================== Writer Skill Hooks ====================

/** Skill 元数据 */
export function useWriterSkills() {
  return useQuery({ queryKey: qk.writer.skills, queryFn: () => api.writer.getSkills() });
}

/** 角色列表 */
export function useCharacters() {
  return useQuery({ queryKey: qk.writer.characters, queryFn: () => api.writer.getCharacters() });
}

/** 角色详情 */
export function useCharacter(name, enabled = true) {
  return useQuery({
    queryKey: qk.writer.character(name),
    queryFn: () => api.writer.getCharacter(name),
    enabled: !!name && enabled,
  });
}

/** 角色主时间线 */
export function useCharacterTimeline(name, enabled = true) {
  return useQuery({
    queryKey: qk.writer.characterTimeline(name),
    queryFn: () => api.writer.getCharacterTimeline(name),
    enabled: !!name && enabled,
  });
}

/** 保存角色 */
export function useSaveCharacter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ name, title, content }) => api.writer.saveCharacter(name, title, content),
    onSuccess: (_d, { name }) => {
      qc.invalidateQueries({ queryKey: qk.writer.characters });
      qc.invalidateQueries({ queryKey: qk.writer.character(name) });
    },
  });
}

/** 大纲 */
export function useOutline() {
  return useQuery({ queryKey: qk.writer.outline, queryFn: () => api.writer.getOutline() });
}

/** 保存大纲 */
export function useSaveOutline() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ outline, plan }) => api.writer.saveOutline(outline, plan),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.writer.outline }),
  });
}

/** 章节树 */
export function useChapters(refetchInterval = 15000) {
  return useQuery({ queryKey: qk.writer.chapters, queryFn: () => api.writer.getChapters(), refetchInterval });
}

/** 章节正文 */
export function useChapter(file, enabled = true) {
  return useQuery({
    queryKey: qk.writer.chapter(file),
    queryFn: () => api.writer.getChapter(file),
    enabled: !!file && enabled,
  });
}

/** 思想笔记列表 */
export function useNotes() {
  return useQuery({ queryKey: qk.writer.notes, queryFn: () => api.writer.getNotes() });
}

/** 保存思想笔记 */
export function useSaveNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ name, title, content, tags }) => api.writer.saveNote(name, title, content, tags),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.writer.notes }),
  });
}

/** 删除思想笔记 */
export function useDeleteNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name) => api.writer.deleteNote(name),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.writer.notes }),
  });
}

/** 素材：benchmarks / worldbuilding / tracking */
export function useBenchmarks() {
  return useQuery({ queryKey: qk.writer.benchmarks, queryFn: () => api.writer.getBenchmarks() });
}
export function useWorldbuilding() {
  return useQuery({ queryKey: qk.writer.worldbuilding, queryFn: () => api.writer.getWorldbuilding() });
}
export function useTracking() {
  return useQuery({ queryKey: qk.writer.tracking, queryFn: () => api.writer.getTracking() });
}

/** 章节修改意见 */
export function useFeedback(chapter) {
  return useQuery({
    queryKey: qk.writer.feedback(chapter),
    queryFn: () => api.writer.getFeedback(chapter),
    refetchInterval: 10000,
  });
}

/** 提交修改意见 */
export function useAddFeedback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ chapter, content, dimension }) => api.writer.addFeedback(chapter, content, dimension),
    onSuccess: (_d, { chapter }) => {
      qc.invalidateQueries({ queryKey: qk.writer.feedback(chapter) });
      qc.invalidateQueries({ queryKey: qk.writer.feedback('all') });
    },
  });
}

/** 意见状态流转 */
export function useSetFeedbackStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }) => api.writer.setFeedbackStatus(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.writer.feedback });
    },
  });
}

/** 蝴蝶效应影响分析 */
export function useImpact(q, enabled = false) {
  return useQuery({
    queryKey: qk.writer.impact(q),
    queryFn: () => api.writer.getImpact(q),
    enabled: enabled && !!q,
  });
}

/** 创建任务 */
export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.createTask(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.tasks });
      qc.invalidateQueries({ queryKey: qk.dashboard });
    },
  });
}

/** 执行/取消/重试任务 */
export function useTaskAction(action) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api[action](id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.tasks });
      qc.invalidateQueries({ queryKey: qk.dashboard });
    },
  });
}
