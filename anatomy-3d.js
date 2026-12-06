(function () {
  var THREE_SRC = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
  var GLTF_SRC = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js";
  var DRACO_SRC = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/DRACOLoader.js";
  var DRACO_DECODER = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/draco/gltf/";
  var ORBIT_SRC = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js";
  var SUPABASE_MODELS_BASE = "https://dbkxgbeisgyjilflkneq.supabase.co/storage/v1/object/public/models/";
  var Quiz = window.MedGenAnatomyQuiz;

  function resolveModelUrl(url) {
    if (!url) return "";
    var clean = String(url).trim();
    if (clean.indexOf("./models/") === 0) {
      return SUPABASE_MODELS_BASE + clean.slice("./models/".length);
    }
    if (clean.indexOf("/models/") === 0) {
      return SUPABASE_MODELS_BASE + clean.slice("/models/".length);
    }
    if (clean.indexOf("models/") === 0) {
      return SUPABASE_MODELS_BASE + clean.slice("models/".length);
    }
    if (/^[a-zA-Z0-9_.-]+\.glb(\?.*)?$/i.test(clean)) {
      return SUPABASE_MODELS_BASE + clean;
    }
    return clean;
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.async = true;
      s.onload = resolve;
      s.onerror = function () { reject(new Error("3D kutubxona yuklanmadi: " + src)); };
      document.head.appendChild(s);
    });
  }

  async function ensureThree() {
    if (!window.THREE) await loadScript(THREE_SRC);
    if (!THREE.GLTFLoader) await loadScript(GLTF_SRC);
    if (!THREE.DRACOLoader) await loadScript(DRACO_SRC);
    if (!THREE.OrbitControls) await loadScript(ORBIT_SRC);
  }

  function el(tag, css, text) {
    var n = document.createElement(tag);
    (css || "").split(";").forEach(function (d) {
      var i = d.indexOf(":");
      if (i > 0) n.style.setProperty(d.slice(0, i).trim(), d.slice(i + 1).trim(), "important");
    });
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function formatPartLabel(name) {
    return String(name || "Nomsiz qism").replace(/_/g, " ");
  }

  var CARD = "background:#0d1a26;color:#e8f0f6;border:1px solid #24394d;border-radius:18px;padding:14px;width:min(96vw,760px);max-height:94vh;overflow:auto;font-family:system-ui,sans-serif";
  var BTN = "padding:9px 13px;border:0;border-radius:10px;background:#56dcc0;color:#06231d;font-weight:700;font-size:13px;margin:4px 4px 4px 0;cursor:pointer";
  var BTN2 = "padding:8px 12px;border:1px solid #24394d;border-radius:10px;background:#13222f;color:#cfe0ec;font-size:13px;margin:4px 4px 4px 0;cursor:pointer";

  function open(url, title) {
    var finalUrl = resolveModelUrl(url);
    var overlay = el("div", "position:fixed;inset:0;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;z-index:99999");
    var card = el("div", CARD);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    var renderer = null, raf = null, quiz = null, mode = "view", meshes = [], model = null, dracoLoader = null;
    var stage = el("div", "width:100%;height:380px;background:#020a12;border:1px solid #1d3042;border-radius:12px;position:relative;overflow:hidden;touch-action:none");
    var status = el("div", "font-size:13px;color:#8fa3b5;margin:8px 0;word-break:break-all", "3D kutubxona yuklanmoqda...");
    var partsBox = el("div", "max-height:150px;overflow:auto;border:1px solid #1d3042;border-radius:10px;padding:6px;font-size:12px;margin-top:6px");
    var quizLine = el("div", "font-size:15px;font-weight:700;margin:8px 0;color:#f6c85f");
    var score = el("div", "font-size:13px;color:#8fa3b5");
    card.appendChild(el("h3", "margin:0 0 6px;font-size:18px", title || "3D anatomiya"));
    card.appendChild(stage); card.appendChild(status);

    var row = el("div", "display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px");
    var opacity = document.createElement("input"); opacity.type = "range"; opacity.min = "0.1"; opacity.max = "1"; opacity.step = "0.05"; opacity.value = "1";
    opacity.style.cssText = "width:150px";
    opacity.oninput = function () {
      meshes.forEach(function (m) {
        if (!m.material) return;
        m.material.opacity = Number(opacity.value);
        m.material.transparent = Number(opacity.value) < 1;
        m.material.needsUpdate = true;
      });
    };
    row.appendChild(el("span", "font-size:13px", "Shaffoflik:")); row.appendChild(opacity);
    var quizBtn = el("button", BTN, "O'yin: toping va bosing"); row.appendChild(quizBtn);
    var hintBtn = el("button", BTN2, "Keyingi savol"); hintBtn.style.display = "none"; row.appendChild(hintBtn);
    var resetBtn = el("button", BTN2, "Kamerani qayta o'rnatish"); row.appendChild(resetBtn);
    card.appendChild(row);
    card.appendChild(quizLine); card.appendChild(score);
    var search = document.createElement("input"); search.placeholder = "Qismni qidirish..."; search.style.cssText = "width:100%;padding:8px;border-radius:8px;border:1px solid #24394d;background:#13222f;color:#e8f0f6;margin-top:8px";
    card.appendChild(search); card.appendChild(partsBox);
    var close = el("button", BTN2 + ";width:100%;margin-top:10px", "Yopish");
    card.appendChild(close);

    var camera, controls, scene, raycaster = null, mouse = null, disposed = false;
    var pointerStart = null, nextTimer = null;
    var dispose = function () {
      disposed = true;
      if (nextTimer) clearTimeout(nextTimer);
      if (raf) cancelAnimationFrame(raf);
      if (dracoLoader) { try { dracoLoader.dispose(); } catch (e) {} }
      if (renderer) { try { renderer.dispose(); } catch (e) {} }
      overlay.remove();
    };
    close.onclick = dispose;
    overlay.addEventListener("click", function (e) { if (e.target === overlay) dispose(); });

    if (!finalUrl) {
      status.textContent = "Bu bo'lim uchun 3D model havolasi ko'rsatilmagan.";
      return;
    }

    ensureThree().then(function () {
      if (disposed) return;
      var w = stage.clientWidth || 600, h = stage.clientHeight || 380;
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      stage.appendChild(renderer.domElement);
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(45, w / h, 0.01, 10000);
      controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;

      // Tabiiy 3D hajm va soyalar ko'rinishi uchun muvozanatli yorug'lik
      scene.add(new THREE.AmbientLight(0xffffff, 0.42));
      var hemi = new THREE.HemisphereLight(0xfff7e8, 0x1e293b, 0.55);
      scene.add(hemi);
      var dl = new THREE.DirectionalLight(0xffffff, 0.85);
      dl.position.set(2, 4, 3);
      scene.add(dl);
      var dl2 = new THREE.DirectionalLight(0x93c5fd, 0.35);
      dl2.position.set(-3, -1, -2);
      scene.add(dl2);

      raycaster = new THREE.Raycaster(); mouse = new THREE.Vector2();

      function animate() {
        if (disposed) return;
        raf = requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      }
      animate();

      // Aylantirish (drag) va bosish (tap/click) ni aniq ajratish
      renderer.domElement.addEventListener("pointerdown", function (ev) {
        if (ev.isPrimary === false) return;
        pointerStart = { x: ev.clientX, y: ev.clientY, t: Date.now() };
      });
      renderer.domElement.addEventListener("pointerup", function (ev) {
        if (!pointerStart) return;
        var dx = ev.clientX - pointerStart.x;
        var dy = ev.clientY - pointerStart.y;
        var dt = Date.now() - pointerStart.t;
        pointerStart = null;
        if (Math.hypot(dx, dy) <= 10 && dt < 600) {
          onPick(ev);
        }
      });

      status.textContent = "Model fayli yuklab olinmoqda...";
      return fetch(finalUrl, { mode: "cors" }).then(function (resp) {
        if (!resp.ok) throw new Error("HTTP " + resp.status + " (" + finalUrl + ")");
        return resp.arrayBuffer();
      }).then(function (buffer) {
        if (disposed) return;
        status.textContent = "3D geometriya ochilmoqda (" + (buffer.byteLength / 1048576).toFixed(2) + " MB)...";

        var loader = new THREE.GLTFLoader();
        if (THREE.DRACOLoader) {
          dracoLoader = new THREE.DRACOLoader();
          dracoLoader.setDecoderPath(DRACO_DECODER);
          dracoLoader.setDecoderConfig({ type: "js" });
          loader.setDRACOLoader(dracoLoader);
        }

        loader.parse(buffer, "", function (gltf) {
          if (disposed) return;
          try {
            model = gltf.scene;
            scene.add(model);
            model.traverse(function (o) {
              if (o.isMesh) {
                var baseMat = o.material ? (Array.isArray(o.material) ? o.material[0].clone() : o.material.clone()) : null;
                if (!baseMat || baseMat.type === "MeshBasicMaterial") {
                  baseMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.55, metalness: 0.05 });
                } else if (baseMat.color && baseMat.color.getHex() === 0xffffff && !baseMat.map) {
                  baseMat.color.setHex(0xe6dcc8);
                }
                o.material = baseMat;
                o.userData.origColor = baseMat.color ? baseMat.color.getHex() : 0xe6dcc8;
                o.userData.partName = (o.name && o.name.trim()) || (o.parent && o.parent.name) || "Qism";
                meshes.push(o);
              }
            });
            var box = new THREE.Box3().setFromObject(model);
            var size = box.getSize(new THREE.Vector3());
            var center = box.getCenter(new THREE.Vector3());
            var maxDim = Math.max(size.x, size.y, size.z) || 1;
            controls.target.copy(center);
            camera.position.set(center.x, center.y + size.y * 0.1, center.z + maxDim * 1.6);
            camera.near = Math.max(maxDim / 1000, 0.01);
            camera.far = maxDim * 20;
            camera.updateProjectionMatrix();
            controls.update();
            buildParts();
            status.textContent = "Modelda " + meshes.length + " ta qism yuklandi. Aylantirish: suring. Tanlash: qism ustiga qisqa bosing.";
          } catch (renderErr) {
            status.textContent = "Sahna chizishda xato: " + (renderErr && renderErr.message ? renderErr.message : String(renderErr));
          }
        }, function (parseErr) {
          if (disposed) return;
          var msg = (parseErr && parseErr.message) ? parseErr.message : String(parseErr || "Noma'lum xato");
          status.textContent = "GLB ochilmadi: " + msg;
        });
      });
    }).catch(function (e) {
      if (!disposed) status.textContent = "Xato: " + (e && e.message ? e.message : String(e));
    });

    function buildParts() {
      partsBox.innerHTML = "";
      var rawNames = meshes.map(function (m) { return m.userData.partName; });
      var names = (Quiz && typeof Quiz.uniqueNames === "function")
        ? Quiz.uniqueNames(rawNames)
        : Array.from(new Set(rawNames.filter(Boolean)));
      names.forEach(function (name) {
        var lab = el("label", "display:flex;gap:8px;align-items:center;padding:3px 4px;cursor:pointer");
        lab.dataset.name = name.toLowerCase();
        var cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = true;
        cb.onchange = function () { meshes.forEach(function (m) { if (m.userData.partName === name) m.visible = cb.checked; }); };
        lab.appendChild(cb); lab.appendChild(document.createTextNode(formatPartLabel(name)));
        partsBox.appendChild(lab);
      });
      search.oninput = function () {
        var q = search.value.trim().toLowerCase();
        partsBox.querySelectorAll("label").forEach(function (l) { l.style.display = !q || l.dataset.name.indexOf(q) !== -1 ? "flex" : "none"; });
      };
    }

    function highlight(mesh, hexColor) {
      if (!mesh || !mesh.material) return;
      var orig = mesh.userData.origColor !== undefined ? mesh.userData.origColor : 0xe6dcc8;
      if (mesh.material.color) mesh.material.color.setHex(hexColor);
      if (mesh.material.emissive) mesh.material.emissive.setHex(hexColor);
      if (mesh.material.emissiveIntensity !== undefined) mesh.material.emissiveIntensity = 0.35;
      setTimeout(function () {
        if (!mesh.material) return;
        if (mesh.material.color) mesh.material.color.setHex(orig);
        if (mesh.material.emissive) mesh.material.emissive.setHex(0x000000);
        if (mesh.material.emissiveIntensity !== undefined) mesh.material.emissiveIntensity = 1;
      }, 1100);
    }

    function highlightByName(partName, hexColor) {
      meshes.forEach(function (m) {
        if (m.userData.partName === partName) highlight(m, hexColor);
      });
    }

    function makeLocalQuiz(rawNames) {
      var pool = Array.from(new Set(rawNames.filter(Boolean)));
      for (var i = pool.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
      }
      return { pool: pool, index: -1, target: "", correct: 0, asked: 0, local: true };
    }

    function onPick(ev) {
      if (!model || !raycaster) return;
      var r = renderer.domElement.getBoundingClientRect();
      mouse.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
      mouse.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      var hit = raycaster.intersectObjects(meshes.filter(function (m) { return m.visible; }), false)[0];
      if (!hit) return;
      var name = hit.object.userData.partName;

      if (mode !== "quiz" || !quiz) {
        quizLine.style.color = "#56dcc0";
        quizLine.textContent = "Tanlangan: " + formatPartLabel(name);
        highlight(hit.object, 0x38bdf8);
        return;
      }

      if (nextTimer) clearTimeout(nextTimer);
      var targetName = quiz.target;
      var isCorrect = false;
      var acc = 0;

      if (!quiz.local && Quiz && typeof Quiz.answer === "function") {
        var res = Quiz.answer(quiz, name);
        if (res && typeof res === "object") {
          targetName = res.target || targetName;
          isCorrect = (res.correct !== undefined) ? !!res.correct : (name === targetName);
          acc = typeof Quiz.accuracy === "function" ? Quiz.accuracy(quiz) : (quiz.asked ? Math.round((quiz.correct / quiz.asked) * 100) : 0);
        } else {
          quiz.asked++;
          isCorrect = (name === targetName);
          if (isCorrect) quiz.correct++;
          acc = Math.round((quiz.correct / quiz.asked) * 100);
        }
      } else {
        quiz.asked++;
        isCorrect = (name === targetName);
        if (isCorrect) quiz.correct++;
        acc = Math.round((quiz.correct / quiz.asked) * 100);
      }

      quizLine.style.color = isCorrect ? "#56dcc0" : "#ff8a8a";
      quizLine.textContent = isCorrect
        ? "To'g'ri: " + formatPartLabel(targetName)
        : "Noto'g'ri. Siz bosdingiz: " + formatPartLabel(name) + ". To'g'risi: " + formatPartLabel(targetName);

      highlight(hit.object, isCorrect ? 0x22c55e : 0xef4444);
      if (!isCorrect && targetName) highlightByName(targetName, 0x22c55e);

      score.textContent = "Natija: " + quiz.correct + " / " + quiz.asked + " (" + acc + "%)";
      nextTimer = setTimeout(nextQ, 1600);
    }

    function nextQ() {
      if (mode !== "quiz" || !quiz) return;
      if (!quiz.local && Quiz && typeof Quiz.nextTarget === "function") {
        if (!Quiz.nextTarget(quiz)) { quizLine.textContent = "Qismlar tugadi."; return; }
      } else {
        quiz.index++;
        if (quiz.index >= quiz.pool.length) { quizLine.textContent = "Qismlar tugadi."; return; }
        quiz.target = quiz.pool[quiz.index];
      }
      quizLine.style.color = "#f6c85f";
      quizLine.textContent = "Toping: " + formatPartLabel(quiz.target);
    }

    hintBtn.onclick = function () {
      if (mode === "quiz" && quiz) {
        if (nextTimer) clearTimeout(nextTimer);
        nextQ();
      }
    };

    quizBtn.onclick = function () {
      if (!model) return;
      mode = mode === "quiz" ? "view" : "quiz";
      if (mode === "quiz") {
        var names = meshes.map(function (m) { return m.userData.partName; });
        quiz = (Quiz && typeof Quiz.newQuiz === "function") ? Quiz.newQuiz(names) : makeLocalQuiz(names);
        quizBtn.textContent = "O'yinni to'xtatish";
        hintBtn.style.display = "inline-block";
        score.textContent = "Natija: 0 / 0";
        nextQ();
      } else {
        if (nextTimer) clearTimeout(nextTimer);
        quizBtn.textContent = "O'yin: toping va bosing";
        hintBtn.style.display = "none";
        quizLine.textContent = "";
        score.textContent = "";
      }
    };
    resetBtn.onclick = function () { if (controls) controls.reset(); };
  }

  window.MedGenAnatomy = { open: open };
})();
