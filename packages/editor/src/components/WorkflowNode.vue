<script setup lang="ts">
import { computed } from 'vue';
import { Handle, Position } from '@vue-flow/core';
import { storeToRefs } from 'pinia';
import { useWorkflowStore } from '../stores/workflow';

const props = defineProps<{
  id?: string;
  data: {
    label: string;
    nodeType: string;
  };
  selected?: boolean;
}>();

const store = useWorkflowStore();
const { lastExecution } = storeToRefs(store);

const label = computed(() => props.data.label);
const nodeType = computed(() => props.data.nodeType);
const isTrigger = computed(
  () =>
    nodeType.value === 'manualTrigger' ||
    nodeType.value === 'webhookTrigger' ||
    nodeType.value === 'cronTrigger' ||
    nodeType.value === 'errorTrigger',
);
const isIf = computed(() => nodeType.value === 'if');
const isSwitch = computed(() => nodeType.value === 'switch');
const isMerge = computed(() => nodeType.value === 'merge');
const showErrorHandle = computed(() => !isTrigger.value);

const executionStatus = computed(() => {
  if (!props.id || !lastExecution.value) return null;
  return lastExecution.value.results.find((r) => r.nodeId === props.id)?.status ?? null;
});

const isSuccess = computed(() => executionStatus.value === 'success');
const isError = computed(() => executionStatus.value === 'error');

const iconLetter = computed(() => label.value.slice(0, 1).toUpperCase());

const typeSubtitle = computed(() => {
  const map: Record<string, string> = {
    manualTrigger: 'trigger: manual',
    webhookTrigger: 'trigger: webhook',
    cronTrigger: 'trigger: schedule',
    errorTrigger: 'trigger: error',
    httpRequest: 'action: request',
    set: 'transform: set',
    code: 'transform: code',
    if: 'logic: if',
    switch: 'logic: switch',
    filter: 'transform: filter',
    merge: 'transform: merge',
    splitOut: 'transform: split',
    aggregate: 'transform: aggregate',
    removeDuplicates: 'transform: unique',
    noOp: 'flow: no-op',
    dateTime: 'transform: date',
    htmlMarkdown: 'transform: html',
    discordWebhook: 'action: discord',
    telegram: 'action: telegram',
    sendEmail: 'action: email',
    github: 'action: github',
    openWeatherMap: 'data: weather',
    slack: 'action: slack',
    slackWebhook: 'action: slack',
    mysql: 'data: mysql',
    redis: 'data: redis',
    postgres: 'data: postgres',
    respondToWebhook: 'output: respond',
    logOutput: 'output: log',
    fail: 'error: fail',
    executeWorkflow: 'action: sub-workflow',
    wait: 'flow: wait',
  };
  return map[nodeType.value] ?? nodeType.value;
});
</script>

<template>
  <div
    class="workflow-node"
    :class="[
      `workflow-node--${nodeType}`,
      {
        'workflow-node--selected': selected,
        'workflow-node--success': isSuccess,
        'workflow-node--error': isError,
      },
    ]"
  >
    <span v-if="isSuccess" class="workflow-node__check" aria-hidden="true">✓</span>

    <Handle
      v-if="!isTrigger && !isMerge"
      type="target"
      :position="Position.Left"
      class="workflow-node__handle"
    />

    <template v-if="isMerge">
      <Handle
        id="0"
        type="target"
        :position="Position.Left"
        class="workflow-node__handle handle-target--0"
      />
      <Handle
        id="1"
        type="target"
        :position="Position.Left"
        class="workflow-node__handle handle-target--1"
      />
      <span class="handle-label handle-label--in-0">1</span>
      <span class="handle-label handle-label--in-1">2</span>
    </template>

    <div class="workflow-node__body">
      <div class="workflow-node__icon-wrap">
        <div class="workflow-node__icon" :data-type="nodeType">{{ iconLetter }}</div>
        <span v-if="isTrigger" class="workflow-node__bolt" aria-hidden="true">⚡</span>
      </div>
      <div class="workflow-node__header">{{ label }}</div>
      <div class="workflow-node__type">{{ typeSubtitle }}</div>
    </div>

    <template v-if="isIf">
      <Handle id="true" type="source" :position="Position.Right" class="handle handle--true" />
      <Handle id="false" type="source" :position="Position.Right" class="handle handle--false" />
      <Handle
        v-if="showErrorHandle"
        id="error"
        type="source"
        :position="Position.Right"
        class="handle handle--error"
      />
      <span class="handle-label handle-label--true">true</span>
      <span class="handle-label handle-label--false">false</span>
      <span v-if="showErrorHandle" class="handle-label handle-label--error">err</span>
    </template>

    <template v-else-if="isSwitch">
      <Handle id="0" type="source" :position="Position.Right" class="handle handle--out-0" />
      <Handle id="1" type="source" :position="Position.Right" class="handle handle--out-1" />
      <Handle id="2" type="source" :position="Position.Right" class="handle handle--out-2" />
      <Handle id="default" type="source" :position="Position.Right" class="handle handle--default" />
      <Handle
        v-if="showErrorHandle"
        id="error"
        type="source"
        :position="Position.Right"
        class="handle handle--error"
      />
      <span class="handle-label handle-label--out-0">0</span>
      <span class="handle-label handle-label--out-1">1</span>
      <span class="handle-label handle-label--out-2">2</span>
      <span class="handle-label handle-label--default">def</span>
      <span v-if="showErrorHandle" class="handle-label handle-label--error">err</span>
    </template>

    <template v-else>
      <Handle type="source" :position="Position.Right" class="handle handle--main" />
      <Handle
        v-if="showErrorHandle"
        id="error"
        type="source"
        :position="Position.Right"
        class="handle handle--error"
      />
      <span v-if="showErrorHandle" class="handle-label handle-label--error">err</span>
    </template>
  </div>
</template>

<style scoped>
.workflow-node {
  position: relative;
  width: 168px;
  min-height: 112px;
  padding: 16px 12px 14px;
  border-radius: 8px;
  border: 2px solid #3a3a3a;
  background: #2b2b2b;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.28);
  color: var(--n8n-text);
}

.workflow-node--if,
.workflow-node--switch,
.workflow-node--merge {
  width: 188px;
  min-height: 128px;
  padding-right: 28px;
}

.workflow-node--merge {
  padding-left: 28px;
}

.handle-target--0 {
  top: 32% !important;
}

.handle-target--1 {
  top: 68% !important;
}

.handle-label--in-0 {
  left: 14px;
  right: auto;
  top: 28%;
}

.handle-label--in-1 {
  left: 14px;
  right: auto;
  top: 64%;
}

.workflow-node--selected {
  border-color: #8b8b8b;
  box-shadow: 0 0 0 1px #8b8b8b, 0 8px 24px rgba(0, 0, 0, 0.4);
}

.workflow-node--success {
  border-color: var(--n8n-success);
  box-shadow: 0 0 0 1px rgba(50, 213, 131, 0.35);
}

.workflow-node--error {
  border-color: var(--n8n-danger);
}

.workflow-node__check {
  position: absolute;
  top: -7px;
  right: -7px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--n8n-success);
  color: #07351f;
  font-size: 11px;
  font-weight: 800;
  display: grid;
  place-items: center;
  z-index: 2;
}

.workflow-node__body {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.workflow-node__icon-wrap {
  position: relative;
  margin-bottom: 10px;
}

.workflow-node__icon {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: #3f3f46;
  color: white;
  display: grid;
  place-items: center;
  font-size: 16px;
  font-weight: 700;
  flex-shrink: 0;
}

.workflow-node__bolt {
  position: absolute;
  top: -6px;
  right: -8px;
  width: 16px;
  height: 16px;
  border-radius: 4px;
  background: #ee4f4f;
  font-size: 9px;
  line-height: 16px;
  display: grid;
  place-items: center;
}

.workflow-node__icon[data-type='manualTrigger'],
.workflow-node__icon[data-type='webhookTrigger'],
.workflow-node__icon[data-type='cronTrigger'] {
  background: #16a34a;
}

.workflow-node__icon[data-type='errorTrigger'],
.workflow-node__icon[data-type='fail'] {
  background: #dc2626;
}

.workflow-node__icon[data-type='httpRequest'] {
  background: #2563eb;
}

.workflow-node__icon[data-type='set'] {
  background: #d97706;
}

.workflow-node__icon[data-type='if'],
.workflow-node__icon[data-type='switch'] {
  background: #db2777;
}

.workflow-node__icon[data-type='slack'],
.workflow-node__icon[data-type='slackWebhook'] {
  background: #4a154b;
}

.workflow-node__icon[data-type='logOutput'] {
  background: #7c3aed;
}

.workflow-node__icon[data-type='convertToBinary'],
.workflow-node__icon[data-type='extractFromBinary'] {
  background: #ea580c;
}

.workflow-node__header {
  font-weight: 600;
  font-size: 13px;
  line-height: 1.25;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.workflow-node__type {
  margin-top: 3px;
  font-size: 11px;
  color: #9a9a9a;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.workflow-node__handle,
.handle {
  width: 10px !important;
  height: 10px !important;
  background: #4a4a4a !important;
  border: 2px solid #c8c8c8 !important;
}

.handle--error {
  top: 76%;
  background: #ef4444 !important;
  border-color: #fca5a5 !important;
}

.handle--true {
  top: 28%;
}

.handle--false {
  top: 52%;
}

.handle--main {
  top: 50%;
}

.handle--out-0 {
  top: 18%;
}

.handle--out-1 {
  top: 34%;
}

.handle--out-2 {
  top: 50%;
}

.handle--default {
  top: 66%;
}

.handle-label {
  position: absolute;
  right: 16px;
  font-size: 9px;
  color: var(--n8n-text-dim);
  pointer-events: none;
}

.handle-label--true {
  top: 24%;
}

.handle-label--false {
  top: 48%;
}

.handle-label--error {
  top: 72%;
  color: #f87171;
}

.handle-label--out-0 {
  top: 14%;
}

.handle-label--out-1 {
  top: 30%;
}

.handle-label--out-2 {
  top: 46%;
}

.handle-label--default {
  top: 62%;
}
</style>
