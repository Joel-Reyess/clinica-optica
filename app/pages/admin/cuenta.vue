<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin-auth' })
useHead({ title: 'Mi cuenta | Panel Clínica Óptica', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const api = useAdminApi()
const form = reactive({ actual: '', nueva: '', repetir: '' })
const errores = ref<string[]>([])
const mensaje = ref('')
const enviando = ref(false)

async function cambiar() {
  errores.value = []
  mensaje.value = ''
  if (form.nueva !== form.repetir) {
    errores.value = ['Las contraseñas nuevas no coinciden.']
    return
  }
  enviando.value = true
  try {
    await api('/clave', { method: 'PUT', body: { actual: form.actual, nueva: form.nueva } })
    form.actual = form.nueva = form.repetir = ''
    mensaje.value = 'Contraseña actualizada. Se cerraron tus otras sesiones.'
  } catch (e) {
    const info = parseApiError(e)
    errores.value = Object.values(info.fields).length ? Object.values(info.fields) : [info.message]
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <AdminShell>
    <h1>Mi cuenta</h1>
    <p class="nota">
      Cambia tu contraseña. Usa al menos 12 caracteres, con mayúsculas, minúsculas y números.
    </p>

    <form
      method="post"
      class="clave"
      autocomplete="off"
      @submit.prevent="cambiar"
    >
      <label>Contraseña actual
        <input
          v-model="form.actual"
          type="password"
          autocomplete="current-password"
          required
          maxlength="200"
        >
      </label>
      <label>Contraseña nueva
        <input
          v-model="form.nueva"
          type="password"
          autocomplete="new-password"
          required
          minlength="12"
          maxlength="200"
        >
      </label>
      <label>Repite la contraseña nueva
        <input
          v-model="form.repetir"
          type="password"
          autocomplete="new-password"
          required
          minlength="12"
          maxlength="200"
        >
      </label>
      <button
        type="submit"
        :disabled="enviando"
      >
        Cambiar contraseña
      </button>
      <p
        v-if="mensaje"
        role="status"
        class="ok"
      >
        {{ mensaje }}
      </p>
      <ul
        v-if="errores.length"
        class="errores"
        role="alert"
      >
        <li
          v-for="e in errores"
          :key="e"
        >
          {{ e }}
        </li>
      </ul>
    </form>
  </AdminShell>
</template>

<style scoped>
h1 {
  margin: 0 0 8px;
}

.nota {
  color: #66758a;
}

.clave {
  display: grid;
  gap: 12px;
  max-width: 380px;
}

.clave label {
  display: grid;
  gap: 4px;
}

.ok {
  color: #1b7a43;
}

.errores {
  margin: 0;
  color: #b42318;
}
</style>
