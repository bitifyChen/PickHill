<script setup>
import StatusBadge from '@/components/admin/StatusBadge.vue'
import { onMounted, ref } from 'vue'
import { PhPlus as Plus } from '@phosphor-icons/vue'
import BaseModal from '@/components/admin/BaseModal.vue'
import DynamicTable from '@/components/admin/DynamicTable.vue'
import { USER_ROLES } from '@/domain/constants'
import { addAdminMember, listAdminMembers, setAdminMemberActive } from '@/services/adminMembers'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const members = ref([])
const loading = ref(false)
const saving = ref(false)
const adding = ref(false)
const email = ref('')
const role = ref(USER_ROLES.ADMIN)
const pageError = ref('')
const formError = ref('')
const message = ref('')
const columns = [
  { prop: 'email', label: 'Google 帳號', minWidth: 250 },
  { prop: 'role', label: '角色', width: 130, format: (value, row) => row.owner ? '專案擁有者' : value === USER_ROLES.ADMIN ? '管理員' : '工作人員' },
  { prop: 'active', label: '狀態', width: 100, slot: 'active' },
]

async function loadMembers() {
  loading.value = true
  pageError.value = ''
  try {
    members.value = await listAdminMembers()
  } catch {
    pageError.value = '無法讀取後台成員，請重新整理後再試。'
  } finally {
    loading.value = false
  }
}

onMounted(loadMembers)

function beginAdd() {
  email.value = ''
  role.value = USER_ROLES.ADMIN
  formError.value = ''
  message.value = ''
  adding.value = true
}

async function addMember() {
  if (saving.value) return
  saving.value = true
  formError.value = ''
  try {
    await addAdminMember(email.value, role.value, auth.user.uid)
    adding.value = false
    message.value = '成員已加入，可以使用名單上的 Google 帳號登入。'
    await loadMembers()
  } catch (error) {
    formError.value = error.code ? '無法新增成員，請確認權限或網路後重試。' : error.message
  } finally {
    saving.value = false
  }
}

async function toggleMember(member) {
  if (saving.value || member.owner) return
  const active = !member.active
  if (!active && !window.confirm(`停用 ${member.email} 的後台權限？`)) return
  message.value = ''
  pageError.value = ''
  saving.value = true
  try {
    await setAdminMemberActive(member.email, active, auth.user.uid)
    message.value = active ? '已恢復成員權限。' : '已停用成員權限。'
    await loadMembers()
  } catch {
    pageError.value = '無法變更成員權限，請稍後再試。'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main class="admin-page table-page">
    <p v-if="pageError" class="error-text" role="alert">{{ pageError }}</p>
    <p v-else-if="message" class="member-feedback" role="status">{{ message }}</p>
    <DynamicTable :data="members" :columns="columns" :loading="loading" row-key="email" empty-text="目前沒有後台成員。">
      <template #tableExtensions>
        <button type="button" class="button-primary" :disabled="saving" @click="beginAdd"><Plus :size="18" /> 新增成員</button>
      </template>
      <template #mobile="{ row }">
        <div class="summary">
          <strong>{{ row.email }}</strong>
          <span>{{ row.owner ? '專案擁有者' : row.role === 'admin' ? '管理員' : '工作人員' }}<StatusBadge :type="row.active ? 'success' : 'info'">{{ row.active ? '已啟用' : '已停用' }}</StatusBadge></span>
        </div>
      </template>
      <template #active="{ row }">
        <StatusBadge :color="row.active ? '#047857' : '#64748b'">{{ row.active ? '已啟用' : '已停用' }}</StatusBadge>
      </template>
      <template #actions="{ row }">
        <span v-if="row.owner" class="owner-label">由專案保護</span>
        <el-button v-else link :type="row.active ? 'warning' : 'primary'" :disabled="saving" @click="toggleMember(row)">{{ row.active ? '停用' : '恢復權限' }}</el-button>
      </template>
    </DynamicTable>

    <BaseModal :open="adding" title="新增後台成員" @close="!saving && (adding = false)">
      <form id="new-member" class="member-form" @submit.prevent="addMember">
        <div class="field"><label for="member-email">Google 帳號信箱</label><el-input id="member-email" v-model.trim="email" type="email" required maxlength="254" autocomplete="off" /></div>
        <div class="field">
          <label for="member-role">角色</label>
          <el-select id="member-role" v-model="role">
            <el-option label="管理員" :value="USER_ROLES.ADMIN" />
            <el-option label="工作人員" :value="USER_ROLES.STAFF" />
          </el-select>
        </div>
        <p v-if="formError" class="error-text" role="alert">{{ formError }}</p>
      </form>
      <template #footer>
        <button type="button" class="button-secondary" :disabled="saving" @click="adding = false">取消</button>
        <button type="submit" form="new-member" class="button-primary" :disabled="saving || !email">{{ saving ? '儲存中' : '新增成員' }}</button>
      </template>
    </BaseModal>
  </main>
</template>

<style scoped>
.member-form { display: grid; gap: 16px; }
.member-form p, .member-feedback { margin: 0; }
.member-feedback { padding: 0 0 12px; color: #047857; }
.owner-label { color: var(--text-soft); font-size: .76rem; }
</style>
