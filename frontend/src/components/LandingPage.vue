<template>
  <div class="landing">
    <header class="landing-bar">
      <span class="brand"><span class="brand-open">OPEN</span><span class="brand-mercy">MERCY</span></span>
      <button class="text-link" @click="$emit('showAuth', 'login')">SIGN IN</button>
    </header>

    <main class="landing-main">
      <h1 class="landing-title">PLAY WITH FRIENDS</h1>
      <p class="landing-copy">Make a room, send the code, start when everyone's in.</p>

      <Button variant="primary" size="lg" block :disabled="loading" @click="create">
        {{ loading ? 'ENTERING…' : 'CREATE A ROOM' }}
      </Button>

      <form class="join" @submit.prevent="join">
        <label class="join-label" for="landing-code">Got a code?</label>
        <div class="join-row">
          <input
            id="landing-code"
            v-model="code"
            class="join-input"
            maxlength="6"
            placeholder="BQ7K2M"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            @input="problem = ''"
          />
          <Button type="submit" variant="secondary" size="lg" :disabled="loading || code.length < 4">JOIN</Button>
        </div>
        <p v-if="problem" class="join-problem" role="alert">{{ problem }}</p>
      </form>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { normalizeRoomCode, roomCodeProblem } from '@roomCode'
import Button from './ui/Button.vue'
import { currentRoute, navigate } from '../utils/routes'
import { CREATE_AFTER_SIGNIN } from '../utils/landingIntent'

defineProps<{ loading?: boolean }>()
const emit = defineEmits<{ showAuth: [mode: 'login' | 'signup']; playGuest: [] }>()

// An invite link that failed to sign in lands here: keep its code ready.
const code = ref(currentRoute.value.name === 'room' ? currentRoute.value.code : '')
const problem = ref('')

function create() {
  // The lobby reads this once it mounts, so one tap makes the room.
  sessionStorage.setItem(CREATE_AFTER_SIGNIN, '1')
  emit('playGuest')
}

function join() {
  const clean = normalizeRoomCode(code.value)
  problem.value = roomCodeProblem(clean) ?? ''
  if (problem.value) return
  // useRoomUrl enters the room the address names once the guest is in.
  void navigate({ name: 'room', code: clean })
  emit('playGuest')
}
</script>

<style scoped>
.landing {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg-concrete);
  color: var(--text-primary);
}

.landing-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacing-3) var(--spacing-4);
}

.brand {
  display: inline-flex;
  align-items: baseline;
  gap: var(--spacing-2);
  font-family: var(--font-display);
}
.brand-open {
  font-size: var(--text-xl);
  letter-spacing: 0.05em;
}
.brand-mercy {
  font-size: var(--text-sm);
  letter-spacing: 0.2em;
  color: var(--color-alert);
}

.text-link {
  min-height: 44px;
  padding: 0 var(--spacing-2);
  border: none;
  background: none;
  color: var(--text-secondary);
  font-family: var(--font-display);
  font-size: var(--text-sm);
  letter-spacing: 0.1em;
  cursor: pointer;
}
.text-link:hover,
.text-link:focus-visible {
  color: var(--text-primary);
}

.landing-main {
  flex: 1;
  width: 100%;
  max-width: 400px;
  margin: 0 auto;
  padding: var(--spacing-8) var(--spacing-4);
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--spacing-4);
}

.landing-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  letter-spacing: 0.05em;
}
.landing-copy {
  margin: 0 0 var(--spacing-4);
  color: var(--text-secondary);
}

.join {
  margin-top: var(--spacing-6);
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
}
.join-label {
  font-size: var(--text-sm);
  color: var(--text-secondary);
}
.join-row {
  display: flex;
  gap: var(--spacing-2);
}
.join-input {
  flex: 1;
  min-width: 0;
  padding: 0 var(--spacing-3);
  font-family: var(--font-display);
  font-size: var(--text-xl);
  letter-spacing: 0.3em;
  text-transform: uppercase;
  text-align: center;
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
}
.join-input:focus-visible {
  outline: none;
  border-color: var(--color-neon-blue);
}
.join-problem {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-alert);
}
</style>
