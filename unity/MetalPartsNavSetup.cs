using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEngine;
using UnityEngine.AI;

namespace MetalParts
{
    /// <summary>
    /// Настройка навмеша для металлоконструкций: помечает проходимые поверхности
    /// (полы, настилы, пандусы, посадочные площадки) как источники навигации,
    /// а остальные детали — как «не проходимые», чтобы NPC не застревали
    /// в трубах, кондиционерах и мусорных баках.
    ///
    /// Tools -> Metal Parts -> Настроить навигацию
    ///
    /// Префиксы берутся из catalog.json (поле "nav"): walkable / cover.
    /// </summary>
    public class MetalPartsNavSetup : EditorWindow
    {
        // префиксы имён мешей, по которым решаем, проходимая ли поверхность
        static readonly string[] DefaultWalkable = {
            "Floor", "Deck", "Ramp", "Landing", "LandingPad", "Road", "Sidewalk",
            "BalconySlab", "Balcony", "Step", "Tread", "PlatformDeck", "TopRail",
            "Handrail", "PadDeck", "Pad_", "RoofDeck", "RoofPadDeck",
            // слитые меши: роль сохраняется в префиксе (Walkable_*, Cover_*, Detail_*)
            "Walkable",
        };
        static readonly string[] DefaultCover = {
            "Parapet", "Rail", "ToeBoard", "Curb", "Handrail", "Cover",
        };
        // меши, которые NPC не должны проходить насквозь: стены и перегородки квартир
        static readonly string[] Blockers = {
            "Wall", "Partition", "Corner", "Core",
        };

        [MenuItem("Tools/Metal Parts/Настроить навигацию")]
        static void Open() => GetWindow<MetalPartsNavSetup>("Metal Parts Nav");

        void OnGUI()
        {
            EditorGUILayout.HelpBox(
                "Помечает меши MetalParts как источники навмеша: проходимые поверхности\n" +
                "(Floor, Deck, Ramp, Landing, Road...) — проходимые, остальные — нет.\n" +
                "Работает на выделенных объектах, а если ничего не выбрано — на всей сцене.",
                MessageType.Info);

            using (new EditorGUILayout.HorizontalScope())
            {
                if (GUILayout.Button("Применить к выделенному", GUILayout.Height(30)))
                    Apply(Selection.activeGameObject ? Selection.activeGameObject : null, true);
                if (GUILayout.Button("Применить ко всей сцене", GUILayout.Height(30)))
                    Apply(null, false);
            }

            EditorGUILayout.Space(6);
            EditorGUILayout.LabelField("Проходимые префиксы", EditorStyles.boldLabel);
            for (int i = 0; i < DefaultWalkable.Length; i++)
                EditorGUILayout.LabelField("• " + DefaultWalkable[i]);
        }

        static void Apply(GameObject only, bool selectionOnly)
        {
            var roots = new List<GameObject>();
            if (selectionOnly && only) roots.Add(only);
            else roots.AddRange(SceneManagerRoots());

            int walkable = 0, blocked = 0;

            foreach (var root in roots)
            {
                foreach (var mf in root.GetComponentsInChildren<MeshFilter>(true))
                {
                    var go = mf.gameObject;
                    if (go.name.StartsWith("Post") || go.name.StartsWith("Column")) continue;

                    var mod = go.GetComponent<NavMeshModifier>() ?? go.AddComponent<NavMeshModifier>();
                    bool isWalkable = IsWalkable(go.name);

                    mod.affectNavmesh = true;
                    mod.overrideArea = isWalkable;                       // 1 = Walkable, 0 = Not Walkable
                    mod.ignoreListener = true;

                    // стены и перегородки (квартиры) — препятствия для NPC
                    if (IsBlocker(go.name))
                    {
                        var obs = go.GetComponent<NavMeshObstacle>() ?? go.AddComponent<NavMeshObstacle>();
                        obs.shape = NavMeshObstacleShape.Box;
                        obs.carving = true;
                        obs.carveOnlyStationary = false;
                        obs.avoidancePriority = 60;
                        blocked++;
                    }
                    else if (isWalkable)
                    {
                        walkable++;
                        go.isStatic = true;
                    }
                    else
                    {
                        blocked++;
                    }
                    EditorUtility.SetDirty(go);
                }
            }

            Debug.Log($"MetalParts Nav: проходимых поверхностей {walkable}, исключено из навмеша {blocked}. " +
                      "Осталось запечь навмеш (Window -> AI -> Navigation или NavMeshSurface).");
        }

        static bool IsWalkable(string name)
        {
            foreach (var p in DefaultWalkable)
                if (name.StartsWith(p)) return true;
            return false;
        }

        static bool IsBlocker(string name)
        {
            foreach (var p in Blockers)
                if (name.StartsWith(p)) return true;
            return false;
        }

        static GameObject[] SceneManagerRoots()
        {
#if UNITY_2022_2_OR_NEWER
            return UnityEngine.SceneManagement.SceneManager.GetActiveScene().GetRootGameObjects();
#else
            return UnityEngine.SceneManagement.SceneManager.GetActiveScene().GetRootGameObjects();
#endif
        }
    }
}
