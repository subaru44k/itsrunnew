<template>
  <section class="schedule-photo" aria-labelledby="schedule-photo-heading">
    <div class="heading-row">
      <h3 id="schedule-photo-heading">{{ copy('現地の予定表をお持ちですか？', 'Have a photo of the schedule?') }}</h3>
    </div>
    <p>{{ copy('競技場入口の予定表の写真をお送りいただけると、利用予定の更新に役立ちます。写真は公開されません。', 'Your photos help keep ItsRun’s schedules current and accurate for everyone. We appreciate photos of the schedule at the track entrance. Photos will not be published.') }}</p>
    <button type="button" class="photo-action" @click="open('photo')">
      <v-icon icon="mdi-camera-outline" size="20" aria-hidden="true" />
      {{ copy('競技場利用スケジュールの写真を送る', 'Send a photo of the track schedule') }}
    </button>
    <button type="button" class="photo-action dm-action" @click="open('dm')">
      <v-icon icon="mdi-message-outline" size="20" aria-hidden="true" />
      {{ copy('XのDMで送る', 'Send via X DM') }}
    </button>
    <dialog ref="dialog" class="photo-dialog" aria-labelledby="photo-dialog-heading" @close="onClose" @click="onBackdrop">
      <div class="dialog-content">
        <div class="dialog-header">
          <h2 id="photo-dialog-heading">{{ mode === 'dm' ? copy('XのDMで送る', 'Send via X DM') : copy('競技場利用スケジュールの写真を送る', 'Send a photo of the track schedule') }}</h2>
          <button type="button" class="close-action" :aria-label="copy('閉じる', 'Close')" @click="close"><v-icon icon="mdi-close" size="24" aria-hidden="true" /></button>
        </div>
        <p class="facility-name">{{ copy('織田フィールド', 'Oda Field') }}</p>
        <template v-if="mode === 'dm'">
          <p>{{ copy('ご協力ありがとうございます。いつラン（@itsrun_page）へ予定表の写真をお送りください。撮影日も分かれば助かります。アカウント名と写真は公開しません。', 'Thank you for helping! Send the photo to @itsrun_page and include the date taken if known. Your account name and photo will not be published.') }}</p>
          <p class="hint">{{ copy('予定表だけを写してください。OpenAIの画像認識で読み取り、運営者が確認します。','Include only the schedule. We use OpenAI to read it and review it ourselves.') }}</p>
          <a href="https://x.com/itsrun_page" target="_blank" rel="noopener noreferrer" class="profile-link">{{ copy('Xのプロフィールを見る', 'View X profile') }}<LinkIcon /></a>
          <button type="button" class="submit-action" @click="close">{{ copy('閉じる', 'Close') }}</button>
        </template>
        <template v-else-if="submitted">
          <div class="success" role="status">
            <v-icon icon="mdi-check-circle-outline" size="34" aria-hidden="true" />
            <h3>{{ copy('ご協力ありがとうございます！', 'Thank you for helping!') }}</h3>
            <p v-if="duplicate">{{ copy('この写真はすでに受け付けています。再送は不要です。','We already received this photo. No need to send it again.') }}</p>
            <p v-else>{{ copy('写真を受け付けました。内容を確認し、予定の更新に活用します。', 'Photo received. We’ll check it against the schedule.') }}</p>
          </div>
          <button type="button" class="submit-action" @click="close">{{ copy('利用予定に戻る', 'Back to the schedule') }}</button>
        </template>
        <form v-else @submit.prevent="submit">
          <p>{{ copy('年月が分かるように、予定表だけを写してください。', 'Include the month and year. Photograph only the schedule.') }}</p>
          <div v-if="photo" class="image-preview">
            <img v-if="!imageFailed" :src="previewUrl" :alt="copy('選択した写真の確認', 'Preview of selected photo')" @error="imageFailed = true" />
            <p v-else class="hint">{{ copy('この端末では読み込めません。JPEGまたはPNGに変換してください。', 'Please convert the photo to JPEG or PNG on this device.') }}</p>
            <div class="file-row"><span>{{ photo.name }}</span><button type="button" @click="clearPhoto">{{ copy('削除', 'Remove') }}</button></div>
          </div>
          <div class="photo-choices">
            <button type="button" @click="cameraInput?.click()"><v-icon icon="mdi-camera-outline" size="20" aria-hidden="true" />{{ photo ? copy('撮り直す', 'Retake photo') : copy('写真を撮る', 'Take photo') }}</button>
            <button type="button" @click="fileInput?.click()"><v-icon icon="mdi-image-outline" size="20" aria-hidden="true" />{{ photo ? copy('写真を変更', 'Change photo') : copy('写真を選ぶ', 'Choose photo') }}</button>
          </div>
          <input ref="cameraInput" type="file" accept="image/*" capture="environment" hidden @change="choosePhoto" />
          <input ref="fileInput" type="file" accept="image/*" hidden @change="choosePhoto" />
          <p v-if="error" class="error" role="alert">{{ error }}</p>
          <label class="date-field"><strong>{{ copy('撮影日（任意）', 'Date taken (optional)') }}</strong>
            <input v-model="checkedDate" @input="source = 'manual'" type="date" :max="today" />
          </label>
          <p class="hint">{{ copy('写真は非公開で31日間保管します。OpenAIの画像認識で読み取り、運営者が確認します。','We keep photos private for 31 days and use OpenAI to read them before human review.') }}</p>
          <button type="submit" class="submit-action" :disabled="!photo || busy || imageFailed">{{ busy ? copy('送信中…','Sending…') : copy('送信する', 'Submit') }}</button>
        </form>
      </div>
    </dialog>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import LinkIcon from './LinkIcon.vue';
import { localDateKey } from '../model/availability';

const props = defineProps<{ english: boolean }>();
const copy = (ja: string, en: string) => props.english ? en : ja;
const dialog = ref<HTMLDialogElement | null>(null);
const cameraInput = ref<HTMLInputElement | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const photo = ref<File | null>(null);
const previewUrl = ref('');
const imageFailed = ref(false);
const error = ref('');
const today = ref(localDateKey(new Date()));
const checkedDate = ref('');
const source = ref('');
const duplicate = ref(false);
const endpoint = 'https://vimf7c2mcb.execute-api.ap-northeast-1.amazonaws.com/photo';
const submitted = ref(false);
const mode = ref<'photo' | 'dm'>('photo');

function clearPhoto() {
  checkedDate.value = '';
  source.value = '';
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = '';
  photo.value = null;
  imageFailed.value = false;
  error.value = '';
}
function open(value: 'photo' | 'dm') {
  mode.value = value;
  today.value = localDateKey(new Date());
  duplicate.value = false;
  submitted.value = false;
  clearPhoto();
  dialog.value?.showModal();
}
function close() { dialog.value?.close(); }
function onBackdrop(event: MouseEvent) { if (event.target === dialog.value) close(); }
function onClose() { clearPhoto(); submitted.value = false; }
async function choosePhoto(event: Event) {
  const input = event.target as HTMLInputElement;
  const selected = input.files?.[0];
  input.value = '';
  if (!selected) return;
  if (!/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(selected.type) || selected.size === 0 || selected.size > 10 * 1024 * 1024) {
    error.value = copy('10MB以下の画像（JPEG、PNG、WebP、HEIC等）を選択してください。', 'Choose a JPEG, PNG, WebP, HEIC or similar image no larger than 10 MB.');
    return;
  }
  clearPhoto();
  photo.value = selected;
  previewUrl.value = URL.createObjectURL(selected);
  try {
    const { parse } = await import('exifr');
    const tags = await parse(selected, { pick: ['DateTimeOriginal'], gps: false, reviveValues: false });
    const date = String(tags?.DateTimeOriginal ?? '').slice(0, 10).replaceAll(':', '-');
    if (photo.value === selected && !source.value && !busy.value && /^20\d\d-\d\d-\d\d$/.test(date)
        && date <= today.value && new Date(date).toISOString().startsWith(date)) {
      checkedDate.value = date;
      source.value = 'exif';
    }
  } catch { /* A missing date never prevents submission. */ }
}
const busy = ref(false);

async function resize(file: File) {
  const image = new Image();
  image.src = previewUrl.value;
  await image.decode();
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.round(scale * image.naturalWidth);
  canvas.height = Math.round(scale * image.naturalHeight);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.91, 0.82, 0.72, 0.6]) {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= 2_050_000 && photo.value === file) return blob;
  }
  throw Error();
}

async function submit() {
  if (!photo.value) return;
  const now = localDateKey(new Date());
  if (checkedDate.value && (checkedDate.value > now || !/^\d{4}-\d{2}-\d{2}$/.test(checkedDate.value))) {
    error.value = copy('撮影日は今日以前を選択してください。', 'Choose today or an earlier date.');
    return;
  }
  if (busy.value) return;
  busy.value = true;
  const file = photo.value;
  const date = checkedDate.value;
  try {
    const dateSource = source.value;
    const image = await resize(file);
    const bytes = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(image);
    });
    if (photo.value !== file) return;
    const response = await fetch(endpoint, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
      body: JSON.stringify({ bytes, date, dateSource }), headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(45000),
    });
    if (photo.value !== file) return;
    if (response.status === 429) {
      error.value = copy('本日の受付上限です。明日またお試しください。', 'Daily limit reached. Please try again tomorrow.');
      return;
    }
    if (response.status === 503) {
      error.value = copy('受付を一時停止しています。しばらくしてからお試しください。', 'Busy. Please try again later.');
      return;
    }
    if (!response.ok) throw Error();
    const result = await response.json();
    if (photo.value !== file) return;
    duplicate.value = result.status === 'duplicate';
    clearPhoto();
    submitted.value = true;
  } catch {
    if (photo.value === file) error.value = copy('送信できません。接続と写真のサイズ・形式を確認してください。', 'Could not submit. Check the connection, image size and format.');
  } finally { busy.value = false; }
}
onBeforeUnmount(clearPhoto);
</script>

<style scoped>
.schedule-photo { margin-top: 14px; padding: 12px; background: var(--run-bg); border: 1px solid var(--run-line); border-radius: 9px; font-size: 13px; }
.heading-row, .dialog-header, .file-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.heading-row { flex-wrap: wrap; }
h3 { margin: 0; font-size: 15px; font-weight: 600; }
.hint { font-size: 12px; color: var(--run-muted); }
.schedule-photo p { margin: 5px 0 9px; }
button { font: inherit; cursor: pointer; }
button:focus-visible, a:focus-visible { outline: 2px solid var(--run-blue); outline-offset: 2px; }
.photo-action, .photo-choices button { display: flex; align-items: center; justify-content: center; gap: 7px; border: 1px solid var(--run-blue); background: white; color: var(--run-blue); border-radius: 8px; min-height: 44px; padding: 9px 10px; font-weight: 600; }
.photo-action { width: 100%; text-align: center; line-height: 1.45; }
.dm-action { margin-top: 8px; }
.photo-dialog { width: min(calc(100% - 32px), 480px); max-height: min(90vh, 740px); margin: auto; padding: 0; border: 0; border-radius: 16px; background: white; color: var(--run-ink); box-shadow: 0 16px 50px #11234a33; overflow: auto; }
.photo-dialog::backdrop { background: #11234a80; }
.dialog-content { padding: 18px; font-size: 14px; }
.dialog-header h2 { font-size: 18px; line-height: 1.4; font-weight: 650; margin: 0; }
.close-action { flex-shrink: 0; width: 44px; height: 44px; background: transparent; border: 0; color: var(--run-muted); }
.facility-name { color: var(--run-muted); margin: 2px 0 10px !important; }
.photo-choices { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 12px 0; }
.photo-choices button { font-size: 14px; }
.image-preview { border: 1px solid var(--run-line); border-radius: 8px; padding: 8px; }
.image-preview img { width: 100%; height: auto; max-height: 240px; object-fit: contain; display: block; background: var(--run-bg); }
.file-row { padding-top: 4px; font-size: 12px; }
.file-row span { overflow-wrap: anywhere; }
.file-row button { min-height: 44px; border: 0; color: var(--run-blue); background: transparent; flex-shrink: 0; }
.date-field { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: 8px; margin: 12px 0 4px; }
.date-field input { min-height: 44px; color: var(--run-ink); border: 1px solid #9caec9; border-radius: 7px; padding: 5px 8px; background: white; }
.error { color: #9a2634; }
.submit-action { width: 100%; background: var(--run-blue); color: white; border: 0; border-radius: 8px; min-height: 46px; font-weight: 600; margin-top: 10px; }
.submit-action:disabled { background: #e8eef7; color: #66758c; cursor: not-allowed; }
.profile-link { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; color: var(--run-blue); }
.success { text-align: center; padding: 18px 6px; color: #006154; }
.success p { color: var(--run-ink); }
@media (max-width: 699px) {
  .photo-dialog { width: 100%; max-width: 100%; max-height: 92dvh; margin: auto 0 0; border-radius: 18px 18px 0 0; }
  .dialog-content { padding: 16px 16px calc(18px + env(safe-area-inset-bottom, 0px)); }
}
</style>
