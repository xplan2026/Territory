#!/usr/bin/env node
/**
 * 博客图片批量生成脚本
 * 文章: ACE-Step1.5 生成中文歌曲最佳实践
 * 图片命名规范: {博客序号}-{slug}-{章节序号}-{英文描述}.jpg
 *   - 博客序号: 05（第 5 篇博客）
 *   - slug: ace-step1.5-song
 *   - 章节序号: 00=封面, 01~07=章节配图
 * 调用 singer-agent 的 generate-image.js（智谱 CogView-3-Flash）
 */

const { execSync } = require('child_process');
const path = require('path');

const GEN_SCRIPT = '/workspace/Prod-Agent/singer/scripts/generate-image.js';
const OUT_DIR = '/workspace/data/blog-posts/images';
const SIZE = '1024x1024';
const PROVIDER = 'zhipu';

// [文件名, 提示词]
const images = [
  [
    '05-ace-step1.5-song-00-cover.jpg',
    '扁平插画风格，AI 音乐生成的科技感封面图。中央是一个发光的音乐播放器界面，音符从播放器中飘出化作代码符号与声波曲线，背景是深蓝紫色渐变星空，点缀电子音轨线。现代极简科技插画风，高对比度，构图居中，适合技术博客封面'
  ],
  [
    '05-ace-step1.5-song-01-model.jpg',
    '扁平插画，人工智能音乐模型架构示意图。左侧是歌词文本与音符输入，中间是发光的人工神经网络节点网络，右侧输出一段音乐波形与播放按钮。深蓝紫色背景，科技感插画，简洁示意风格，信息图'
  ],
  [
    '05-ace-step1.5-song-02-prompt.jpg',
    '扁平插画，上下两层结构的提示词卡片示意图。上层是彩色标签云（流行、轻快、钢琴、124BPM），下层是带方括号英文段落标记的歌词文本行。中间用向下箭头连接，象征双层提示词结构。深色背景，干净的信息图风格'
  ],
  [
    '05-ace-step1.5-song-03-lyrics.jpg',
    '扁平插画，歌词文本编辑界面对比示意图。左侧显示正确格式：方括号英文段标 Verse Chorus 配中文歌词行；右侧显示错误格式：中文括号段落、带引号的歌词行。中间有绿色对勾与红色叉号对比标注。科技感信息图，深蓝背景'
  ],
  [
    '05-ace-step1.5-song-04-purity.jpg',
    '扁平插画，表达歌词纯净度概念。一页干净的稿纸上只有中文汉字歌词，音符环绕；一个禁止符号盖在夹杂的英文字母上，象征不要混入英文。深蓝紫色背景，极简科技插画，信息图'
  ],
  [
    '05-ace-step1.5-song-05-structure.jpg',
    '扁平插画，歌曲结构时间线图。横向时间轴上依次排列色块并标注：Intro、Verse、Chorus、Verse、Chorus、Bridge、Outro，每个色块不同颜色，播放指针停在中间。深色背景，音乐时间线示意图，信息图'
  ],
  [
    '05-ace-step1.5-song-06-workflow.jpg',
    '扁平插画，三步工作流流程图。第一步写歌词（笔与纸），第二步构建提示词（代码括号与标签），第三步生成迭代（循环箭头与播放器）。三个圆形图标横向排列用箭头连接，深蓝紫背景，科技感信息图'
  ],
  [
    '05-ace-step1.5-song-07-checklist.jpg',
    '扁平插画，一张检查清单卡片。清单上有勾选框与音乐符号，多数已打勾，卡片漂浮在深色背景上，周围点缀音符与星光，简洁清单信息图风格'
  ]
];

let success = 0;
for (const [file, prompt] of images) {
  const out = path.join(OUT_DIR, file);
  console.log(`\n=== 生成 ${file} ===`);
  try {
    execSync(
      `node ${GEN_SCRIPT} "${prompt.replace(/"/g, '\\"')}" ${SIZE} ${out} ${PROVIDER}`,
      { stdio: 'inherit', timeout: 180000 }
    );
    success++;
  } catch (e) {
    console.error(`❌ 生成失败: ${file}: ${e.message}`);
  }
}

console.log(`\n完成: ${success}/${images.length} 张图片生成成功`);
process.exit(success === images.length ? 0 : 1);
