// تفضيلات العرض فقط (الوضع الداكن وحجم الخط) — لا بيانات في التخزين المحلي
try { var t = localStorage.getItem('mk-theme'); if (t) document.documentElement.dataset.theme = t; var f = localStorage.getItem('mk-fs'); if (f) document.documentElement.style.setProperty('--fs', f + 'px'); } catch (e) { }
