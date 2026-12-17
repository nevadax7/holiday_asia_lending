(function () {
  'use strict';

  function testImage(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(true); };
      img.onerror = function () { resolve(false); };
      img.src = src;
    });
  }

  function resolveLogo() {
    var imgEl = document.getElementById('brand-logo-img');
    var fallbackEl = document.getElementById('brand-logo-fallback');
    if (!imgEl || !fallbackEl) return;
    testImage(imgEl.getAttribute('data-src')).then(function (ok) {
      if (ok) {
        imgEl.src = imgEl.getAttribute('data-src');
        imgEl.hidden = false;
        fallbackEl.hidden = true;
      } else {
        imgEl.hidden = true;
        fallbackEl.hidden = false;
      }
    });
  }

    // Простой полноэкранный просмотр одной картинки — переиспользует те же
  // CSS-классы, что и лайтбокс фото отелей в resorts-render.js, но без
  // стрелок/счётчика (тут всего одно изображение). Картинка открывается
  // как обычный <img>, поэтому на телефоне доступно "нажать и удерживать →
  // Сохранить изображение", а на компьютере — клик правой кнопкой мыши.
  function openSimpleLightbox(src, alt, fileName) {
    var overlay = document.createElement('div');
    overlay.className = 'lightbox-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'lightbox-close';
    closeBtn.setAttribute('aria-label', 'Закрыть просмотр');
    closeBtn.innerHTML = '&times;';

    var inner = document.createElement('div');
    inner.className = 'lightbox-inner';

    var img = document.createElement('img');
    img.className = 'lightbox-image';
    img.src = src;
    img.alt = alt || '';
    inner.appendChild(img);

    var saveLink = document.createElement('a');
    saveLink.className = 'lightbox-save';
    saveLink.href = src;
    saveLink.download = fileName || (src.split('/').pop() || 'holiday-asia-photo.jpg').split('?')[0];
    saveLink.textContent = 'Сохранить фото';

    var saveHint = document.createElement('p');
    saveHint.className = 'lightbox-save-hint';
    saveHint.textContent = 'На телефоне также можно нажать и удерживать фотографию.';

    overlay.appendChild(closeBtn);
    overlay.appendChild(inner);
    overlay.appendChild(saveLink);
    overlay.appendChild(saveHint);

    function close() {
      overlay.classList.remove('is-visible');
      document.body.classList.remove('lightbox-open');
      document.removeEventListener('keydown', onKeydown);
      setTimeout(function () { overlay.remove(); }, 200);
    }
    function onKeydown(e) {
      if (e.key === 'Escape') close();
    }

    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) close();
    });
    document.addEventListener('keydown', onKeydown);

    document.body.classList.add('lightbox-open');
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('is-visible'); });
  }

  function setupUniversalImageViewer() {
    document.addEventListener('click', function (event) {
      var img = event.target.closest('.country-card__media img, .hotel-card__media img');
      if (!img) return;
      event.preventDefault();
      event.stopPropagation();
      openSimpleLightbox(img.currentSrc || img.src, img.alt || 'Holiday Asia');
    });

    Array.prototype.forEach.call(document.querySelectorAll('.form-invitation-card'), function (card) {
      var openCardImage = function () {
        openSimpleLightbox(card.getAttribute('data-image-src'), card.getAttribute('data-image-alt'));
      };
      card.addEventListener('click', openCardImage);
    });
  }

  function resolveInviteImage() {
    var wrap = document.getElementById('invite-media');
    if (!wrap) return;
    var src = wrap.getAttribute('data-src');
    testImage(src).then(function (ok) {
      if (ok) {
        wrap.innerHTML = '<img src="' + src + '" alt="Приглашение The Hill Residence">';
        wrap.classList.add('invite-media--clickable');
        wrap.setAttribute('role', 'button');
        wrap.setAttribute('tabindex', '0');
        wrap.setAttribute('aria-label', 'Открыть изображение приглашения на весь экран');
        var openThis = function () { openSimpleLightbox(src, 'Приглашение The Hill Residence'); };
        wrap.addEventListener('click', openThis);
        wrap.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openThis(); }
        });
      }
    });
  }

  function resolveBackground() {
    var el = document.getElementById('bg-layer');
    if (!el) return;
    var src = el.getAttribute('data-src');
    testImage(src).then(function (ok) {
      if (ok) el.style.backgroundImage = 'url("' + src + '")';
      else el.classList.add('bg-layer--placeholder');
    });
  }

  // ---------- invitation page: participation number + save-to-gallery ----------

  // После участия сохраняем лицевую сторону приглашения.
  // Персональный номер дорисовывается на том же PNG в блоке под картинкой.
  var TICKET_TEMPLATE_SRC = 'invitation-front.png?v=bavarian-front-ticket-20261216';

  function generateTicketNumber() {
    var bytes = new Uint32Array(1);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      bytes[0] = Math.floor(Math.random() * 0xffffffff);
    }
    return ('0000000' + (bytes[0] % 10000000)).slice(-7);
  }

  // Шаблон грузим ЗАРАНЕЕ (как только открылась страница), а не в момент
  // клика по "Сохранить" — иначе пока грузится картинка 1-2МБ, браузер может
  // решить, что клик пользователя "устарел", и молча заблокировать окно
  // "Поделиться/Сохранить" без единой ошибки на экране.
  var preloadedTemplateImg = null;
  var preloadedTemplateFailed = false;

  function preloadTicketTemplate() {
    var img = new Image();
    img.onload = function () { preloadedTemplateImg = img; };
    img.onerror = function () { preloadedTemplateFailed = true; };
    img.src = TICKET_TEMPLATE_SRC;
  }

  function paintTicketImage(canvas, ctx, img, number, callback) {
    try {
      var W = img.naturalWidth;
      var imageHeight = img.naturalHeight;
      var panelHeight = Math.round(imageHeight * 0.55);
      var panelTop = imageHeight;
      canvas.width = W;
      canvas.height = imageHeight + panelHeight;
      ctx.drawImage(img, 0, 0, W, imageHeight);

      // Номер становится частью самого изображения, как в образце билета.
      ctx.fillStyle = '#f7f1e7';
      ctx.fillRect(0, panelTop, W, panelHeight);

      ctx.fillStyle = '#0c4a4d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 ' + Math.round(W * 0.039) + 'px Arial, sans-serif';
      ctx.fillText('HOLIDAY ASIA', W * 0.5, panelTop + panelHeight * 0.18);

      ctx.strokeStyle = '#caa759';
      ctx.lineWidth = Math.max(2, Math.round(W * 0.0012));
      ctx.beginPath();
      ctx.moveTo(W * 0.55, panelTop + panelHeight * 0.33);
      ctx.lineTo(W * 0.55, panelTop + panelHeight * 0.88);
      ctx.stroke();

      ctx.font = '800 ' + Math.round(W * 0.023) + 'px Arial, sans-serif';
      ctx.fillText('ВАШ НОМЕР УЧАСТНИКА', W * 0.275, panelTop + panelHeight * 0.45);
      ctx.font = '800 ' + Math.round(W * 0.078) + 'px Arial, sans-serif';
      ctx.fillText(number, W * 0.275, panelTop + panelHeight * 0.70, W * 0.46);

      ctx.font = '800 ' + Math.round(W * 0.023) + 'px Arial, sans-serif';
      ctx.fillText('ОПИСАНИЕ', W * 0.775, panelTop + panelHeight * 0.45);
      ctx.font = '400 ' + Math.round(W * 0.021) + 'px Arial, sans-serif';
      ctx.fillText('Предъявите этот номер', W * 0.775, panelTop + panelHeight * 0.61);
      ctx.fillText('в офисе для регистрации', W * 0.775, panelTop + panelHeight * 0.72);
      ctx.fillText('и получения подарка', W * 0.775, panelTop + panelHeight * 0.83);

      canvas.toBlob(function (blob) {
        if (!blob) { callback({ error: 'toblob-failed' }); return; }
        callback({ blob: blob });
      }, 'image/png');
    } catch (err) {
      callback({ error: 'draw-exception' });
    }
  }

  function drawTicketCanvas(number, callback, canvasId) {
    var canvas = document.getElementById(canvasId || 'ticket-canvas');
    if (!canvas) { callback({ error: 'no-canvas' }); return; }
    var ctx = canvas.getContext('2d');

    if (preloadedTemplateImg) {
      paintTicketImage(canvas, ctx, preloadedTemplateImg, number, callback);
      return;
    }
    if (preloadedTemplateFailed) {
      callback({ error: 'template-missing' });
      return;
    }
    // Заранее загрузить не успело — пробуем ещё раз прямо сейчас.
    var img = new Image();
    img.onload = function () {
      preloadedTemplateImg = img;
      paintTicketImage(canvas, ctx, img, number, callback);
    };
    img.onerror = function () {
      preloadedTemplateFailed = true;
      callback({ error: 'template-missing' });
    };
    img.src = TICKET_TEMPLATE_SRC;
  }

  function isIOS() {
    return /iPhone|iPad|iPod/i.test(navigator.userAgent);
  }
  function isAndroid() {
    return /Android/i.test(navigator.userAgent);
  }

  // На iPhone скачивание файла (<a download>) в любом браузере (Safari,
  // Chrome, что угодно — на iOS все они работают на одном движке WebKit)
  // кладёт файл в приложение "Файлы", а не в "Фото" — именно это и было
  // жалобой. Открытие картинки напрямую во весь экран + "нажать и
  // удерживать → Добавить в Фото" — единственный способ, который надёжно
  // и одинаково работает на iPhone независимо от браузера и версии iOS.
  function openImageFullScreen(blob, statusEl) {
    try {
      var url = URL.createObjectURL(blob);
      window.location.href = url;
      statusEl.textContent = 'Сейчас откроется картинка на весь экран — нажмите и удерживайте её → «Добавить в Фото».';
    } catch (err) {
      statusEl.textContent = 'Не удалось открыть картинку. Сделайте скриншот экрана.';
    }
  }

  function downloadBlob(blob, fileName, statusEl) {
    try {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      statusEl.textContent = isAndroid()
        ? 'Изображение скачано. Найдите его в уведомлениях или в галерее/загрузках.'
        : 'Изображение сохранено в папку «Загрузки».';
    } catch (err) {
      statusEl.textContent = 'Не удалось сохранить картинку в этом браузере. Сделайте скриншот экрана.';
    }
  }

  function saveTicketBlob(blob, fileName, statusEl) {
    if (isIOS()) {
      openImageFullScreen(blob, statusEl);
      return;
    }

    var file = null;
    try { file = new File([blob], fileName, { type: 'image/png' }); } catch (err) { file = null; }

    var canUseShare = false;
    if (isAndroid()) {
      try { canUseShare = !!(file && navigator.canShare && navigator.canShare({ files: [file] })); } catch (err) { canUseShare = false; }
    }

    if (canUseShare) {
      navigator.share({ files: [file], title: 'Holiday Asia' })
        .then(function () { statusEl.textContent = 'Готово!'; })
        .catch(function (err) {
          if (err && err.name === 'AbortError') { statusEl.textContent = ''; return; }
          downloadBlob(blob, fileName, statusEl);
        });
    } else {
      downloadBlob(blob, fileName, statusEl);
    }
  }

  function setupInvitationTicket() {
    var participateBtn = document.getElementById('participate-btn');
    if (!participateBtn) return;

    preloadTicketTemplate();

    var ctaBlock = document.getElementById('ticket-cta');
    var optionsBlock = document.getElementById('participation-options');
    var getNumberBtn = document.getElementById('get-number-btn');
    var resultBlock = document.getElementById('ticket-result');
    var numberEl = document.getElementById('ticket-number');
    var previewBtn = document.getElementById('ticket-preview');
    var previewImg = document.getElementById('ticket-image');
    var actions = document.getElementById('ticket-actions');
    var openBtn = document.getElementById('ticket-open-btn');
    var saveBtn = document.getElementById('save-btn');
    var statusEl = document.getElementById('ticket-save-status');
    var currentNumber = null;
    var currentTicketBlob = null;
    var currentTicketUrl = '';
    var currentTicketFileName = '';

    function openCurrentTicket() {
      if (!currentTicketUrl || !currentNumber) return;
      openSimpleLightbox(
        currentTicketUrl,
        'Приглашение Holiday Asia, номер ' + currentNumber,
        currentTicketFileName
      );
    }

    function prepareCurrentTicket() {
      statusEl.textContent = 'Готовим приглашение…';
      previewBtn.hidden = true;
      actions.hidden = true;
      currentTicketBlob = null;

      drawTicketCanvas(currentNumber, function (result) {
        if (result.error) {
          statusEl.textContent = result.error === 'template-missing'
            ? 'Не удалось загрузить изображение приглашения. Обновите страницу и попробуйте снова.'
            : 'Не удалось подготовить картинку. Попробуйте ещё раз.';
          return;
        }

        if (currentTicketUrl) URL.revokeObjectURL(currentTicketUrl);
        currentTicketBlob = result.blob;
        currentTicketFileName = 'holiday-asia-' + currentNumber + '.png';
        currentTicketUrl = URL.createObjectURL(currentTicketBlob);
        previewImg.src = currentTicketUrl;
        previewBtn.hidden = false;
        actions.hidden = false;
        statusEl.textContent = 'Приглашение готово. Откройте или сохраните его на устройство.';
      });
    }

    participateBtn.addEventListener('click', function () {
      var shouldOpen = optionsBlock.hidden;
      optionsBlock.hidden = !shouldOpen;
      participateBtn.setAttribute('aria-expanded', String(shouldOpen));
      if (shouldOpen) optionsBlock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    getNumberBtn.addEventListener('click', function () {
      currentNumber = generateTicketNumber();
      numberEl.textContent = currentNumber;
      ctaBlock.hidden = true;
      resultBlock.hidden = false;
      prepareCurrentTicket();
      resultBlock.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    previewBtn.addEventListener('click', openCurrentTicket);
    openBtn.addEventListener('click', openCurrentTicket);

    saveBtn.addEventListener('click', function () {
      if (!currentNumber) return;
      if (!currentTicketBlob) {
        prepareCurrentTicket();
        return;
      }
      statusEl.textContent = 'Сохраняем приглашение…';
      saveTicketBlob(currentTicketBlob, currentTicketFileName, statusEl);
    });
  }

  function setupClientForm() {
    var form = document.getElementById('client-form');
    if (!form) return;

    var submitBtn = document.getElementById('form-submit');
    var statusEl = document.getElementById('form-status');
    var formCard = document.getElementById('client-form-card');
    var successBlock = document.getElementById('form-success');
    var messengerError = document.getElementById('messenger-error');
    var submitting = false;
    var formTicketBlob = null;
    var formTicketUrl = '';
    var formTicketFileName = '';

    preloadTicketTemplate();

    function getCheckedMessengers() {
      return Array.prototype.map.call(
        form.querySelectorAll('input[name="messenger"]:checked'),
        function (input) { return input.value; }
      ).join(', ');
    }

    var messengerInputs = form.querySelectorAll('input[name="messenger"]');
    Array.prototype.forEach.call(messengerInputs, function (input) {
      input.addEventListener('change', function () {
        if (!input.checked) return;
        Array.prototype.forEach.call(messengerInputs, function (other) {
          if (other !== input && (input.value === 'Не использую мессенджеры' || other.value === 'Не использую мессенджеры')) {
            other.checked = false;
          }
        });
        messengerError.textContent = '';
      });
    });

    function buildSubmissionPayload(participantNumber) {
      var clientName = document.getElementById('client-name').value.trim();
      var visitDate = document.getElementById('visit-date').value;
      var visitTime = document.getElementById('visit-time').value;
      return {
        '_gotcha': form.querySelector('[name="_gotcha"]').value,
        'subject': 'Новая заявка — ' + clientName + ' — ' + visitDate + ' ' + visitTime,
        'Номер участника': participantNumber,
        'name': clientName,
        'phone': document.getElementById('phone-number').value,
        'Количество гостей': document.getElementById('people-count').value,
        'Отель': document.getElementById('hotel-name').value,
        'Дата заезда': document.getElementById('arrival-date').value,
        'Дата выезда': document.getElementById('departure-date').value,
        'Мессенджеры': getCheckedMessengers(),
        'День посещения акции': visitDate,
        'Желаемое время': visitTime,
        'Партнёр Holiday Asia': document.getElementById('partner-name').value || 'Не указан',
        'Страница анкеты': window.location.href
      };
    }

    function showFormTicket(participantNumber) {
      var numberEl = document.getElementById('form-ticket-number');
      var previewBtn = document.getElementById('form-ticket-preview');
      var previewImg = document.getElementById('form-ticket-image');
      var actions = document.getElementById('form-ticket-actions');
      var openBtn = document.getElementById('form-ticket-open');
      var saveBtn = document.getElementById('form-ticket-save');
      var ticketStatus = document.getElementById('form-ticket-status');

      numberEl.textContent = participantNumber;
      ticketStatus.textContent = 'Готовим приглашение…';

      drawTicketCanvas(participantNumber, function (result) {
        if (result.error) {
          ticketStatus.textContent = result.error === 'template-missing'
            ? 'Не удалось загрузить изображение приглашения. Обновите страницу и попробуйте снова.'
            : 'Анкета отправлена, но картинку не удалось подготовить. Сохраните номер участника.';
          return;
        }

        formTicketBlob = result.blob;
        formTicketFileName = 'holiday-asia-' + participantNumber + '.png';
        formTicketUrl = URL.createObjectURL(formTicketBlob);
        previewImg.src = formTicketUrl;
        previewBtn.hidden = false;
        actions.hidden = false;
        ticketStatus.textContent = 'Приглашение готово. Откройте или сохраните его на устройство.';

        var openTicket = function () {
          openSimpleLightbox(formTicketUrl, 'Приглашение Holiday Asia, номер ' + participantNumber, formTicketFileName);
        };
        previewBtn.addEventListener('click', openTicket);
        openBtn.addEventListener('click', openTicket);
        saveBtn.addEventListener('click', function () {
          ticketStatus.textContent = 'Сохраняем приглашение…';
          saveTicketBlob(formTicketBlob, formTicketFileName, ticketStatus);
        });
      }, 'form-ticket-canvas');
    }

    form.addEventListener('submit', function (event) {
      if (submitting) {
        event.preventDefault();
        return;
      }
      var selectedMessenger = form.querySelector('input[name="messenger"]:checked');
      if (!selectedMessenger) {
        event.preventDefault();
        messengerError.textContent = 'Выберите хотя бы один вариант.';
        form.querySelector('input[name="messenger"]').focus();
        return;
      }
      messengerError.textContent = '';
      event.preventDefault();
      submitting = true;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Отправляем…';
      statusEl.textContent = 'Пожалуйста, не закрывайте страницу.';
      var participantNumber = generateTicketNumber();
      var payload = buildSubmissionPayload(participantNumber);

      fetch(form.action, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload)
      }).then(function (response) {
        if (!response.ok) throw new Error('formspree-submit-failed');
        return response.json();
      }).then(function () {
        submitting = false;
        formCard.hidden = true;
        successBlock.hidden = false;
        var visitLabel = payload['День посещения акции'].split('-').reverse().join('.') + ' в ' + payload['Желаемое время'];
        document.getElementById('form-visit-summary').textContent = visitLabel + ' (время Вьетнама)';
        document.getElementById('form-manager-link').href = 'https://wa.me/84814398308?text=' + encodeURIComponent('Здравствуйте! Я отправил(а) заявку Holiday Asia. Номер участника: ' + participantNumber + '. Желаемая дата и время: ' + visitLabel + '.');
        showFormTicket(participantNumber);
        successBlock.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }).catch(function () {
        submitting = false;
        submitBtn.disabled = false;
        submitBtn.textContent = 'Отправить';
        statusEl.textContent = 'Не удалось отправить анкету. Проверьте интернет и попробуйте ещё раз.';
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    resolveLogo();
    resolveInviteImage();
    resolveBackground();
    setupUniversalImageViewer();
    setupInvitationTicket();
    setupClientForm();
  });
})();
