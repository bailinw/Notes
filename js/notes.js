(function () {
  'use strict';
  var OC = window.OC;

  /* ---------------- 笔记列表渲染 ---------------- */
  OC.renderNotes = async function () {
    var el = document.getElementById('notesSearch');
    var q = el ? el.value.trim().toLowerCase() : '';
    var list = await OC.DB.listNotes();
    list = list.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; });

    if (q) {
      list = list.filter(function (n) { return ((n.title || '') + ' ' + (n.body || '')).toLowerCase().indexOf(q) !== -1; });
    }

    var notesListEl = document.getElementById('notesList');
    var notesEmptyEl = document.getElementById('notesEmpty');

    if (!list.length) {
      notesListEl.innerHTML = '';
      notesEmptyEl.classList.add('show');
      notesEmptyEl.querySelector('p').textContent = q ? '没有找到笔记' : '还没有笔记';
      notesEmptyEl.querySelector('span').textContent = q ? '换个关键词试试' : '点击右下角的 + 开始记录';
      return;
    }

    notesEmptyEl.classList.remove('show');
    notesListEl.innerHTML = list.map(function (n, i) { return OC.renderNoteCard(n, i); }).join('');
  };

  OC.renderNoteCard = function (note, idx) {
    var body = note.body || '';
    var date = new Date(note.updatedAt || note.createdAt || Date.now()).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    var delay = Math.min(idx || 0, 12) * 30;

    return '<div class="note" style="animation-delay:' + delay + 'ms" data-id="' + OC.esc(note.id) + '">' +
      '<div class="note-meta-left">' +
        '<div class="note-icon">' +
          '<svg viewBox="0 0 24 24">' +
            '<path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/>' +
            '<line x1="16" y1="8" x2="2" y2="22"/>' +
            '<line x1="17.5" y1="15" x2="9" y2="15"/>' +
          '</svg>' +
        '</div>' +
        '<div class="note-date">' + date + '</div>' +
      '</div>' +
      '<div class="note-content">' +
        '<div class="note-title">' + OC.esc(note.title || '无标题') + '</div>' +
        '<div class="note-author">OC 数据库 / 设定</div>' +
        '<div class="note-desc">' + (OC.renderBodyPreview(body, note.mentions) || '暂无内容...') + '</div>' +
        '<div class="note-footer">' +
          '<span class="note-words">' + body.length + ' 字</span>' +
          '<span class="note-more">...</span>' +
        '</div>' +
      '</div>' +
    '</div>';
  };

  OC.renderBodyPreview = function (body, mentions) {
    body = body || '';
    var parts = [];
    var re = /@([^\s@\uff0c\u3002\uff01\uff1f\u3001,.!?]{1,20})/g;
    var lastIndex = 0;
    var m;
    while ((m = re.exec(body)) !== null) {
      var name = m[1];
      parts.push(OC.esc(body.slice(lastIndex, m.index)));
      if (mentions && mentions[name]) {
        var ent = mentions[name];
        parts.push('<span class="mention" data-type="' + ent.type + '" data-id="' + ent.id + '">@' + OC.esc(name) + '</span>');
      } else {
        parts.push(OC.esc('@' + name));
      }
      lastIndex = re.lastIndex;
    }
    parts.push(OC.esc(body.slice(lastIndex)));
    return parts.join('');
  };
})();