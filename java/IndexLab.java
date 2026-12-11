import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.regex.*;
import java.util.stream.*;

/**
 * Standalone Java reference implementation of the IndexLab retrieval engine.
 * Source-file mode: java java/IndexLab.java --test
 */
public class IndexLab {
    record Document(String id, String title, String body) {}
    record Result(String id, String title, double score) {}
    record Query(List<String> terms, List<String> phrases, boolean any) {
        static Query parse(String input, boolean any) {
            if (input.length() > 180) throw new IllegalArgumentException("Query too long");
            if (input.chars().filter(c -> c == '"').count() % 2 != 0)
                throw new IllegalArgumentException("Unbalanced quotation marks");
            var phrases = new ArrayList<String>();
            var matcher = Pattern.compile("\"([^\"]+)\"").matcher(input);
            while (matcher.find()) {
                var phrase = String.join(" ", tokens(matcher.group(1)));
                if (!phrase.isBlank()) phrases.add(phrase);
            }
            return new Query(tokens(input).stream().distinct().limit(30).toList(), phrases, any);
        }
    }

    static final Pattern TOKEN = Pattern.compile("[\\p{L}\\p{N}]+");
    static List<String> tokens(String value) {
        return TOKEN.matcher(value.toLowerCase(Locale.ROOT)).results().map(MatchResult::group).toList();
    }

    static final class Engine {
        private final Map<String, Document> docs = new LinkedHashMap<>();
        private final Map<String, Map<String, Integer>> index = new HashMap<>();
        private final Map<String, Integer> lengths = new HashMap<>();
        private final Map<String, String> normalized = new HashMap<>();
        private long tokenCount;
        Engine(List<Document> documents) {
            for (Document doc : documents) {
                if (docs.putIfAbsent(doc.id(), doc) != null) throw new IllegalArgumentException("Duplicate document ID");
                var words = tokens(doc.title() + " " + doc.body());
                lengths.put(doc.id(), words.size());
                normalized.put(doc.id(), " " + String.join(" ", words) + " ");
                tokenCount += words.size();
                var frequency = new HashMap<String, Integer>();
                for (String word : words) frequency.merge(word, 1, Integer::sum);
                frequency.forEach((token, count) -> index.computeIfAbsent(token, k -> new HashMap<>()).put(doc.id(), count));
            }
        }
        List<Result> search(Query query) {
            Set<String> candidates = new HashSet<>();
            if (query.terms().isEmpty()) candidates.addAll(docs.keySet());
            else if (query.any()) {
                for (String term : query.terms()) candidates.addAll(index.getOrDefault(term, Map.of()).keySet());
            } else {
                var postings = query.terms().stream().map(t -> index.getOrDefault(t, Map.of()))
                        .sorted(Comparator.comparingInt(Map::size)).toList();
                candidates.addAll(postings.get(0).keySet());
                for (int i = 1; i < postings.size(); i++) candidates.retainAll(postings.get(i).keySet());
            }
            var output = new ArrayList<Result>();
            double avg = Math.max(1, (double)tokenCount / Math.max(1, docs.size()));
            for (String id : candidates) {
                if (query.phrases().stream().anyMatch(p -> !normalized.get(id).contains(" " + p + " "))) continue;
                double score = 0;
                for (String term : query.terms()) {
                    var posting = index.getOrDefault(term, Map.of());
                    int tf = posting.getOrDefault(id, 0);
                    if (tf == 0) continue;
                    double idf = Math.log(1 + (docs.size() - posting.size() + 0.5) / (posting.size() + 0.5));
                    score += idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * lengths.get(id) / avg));
                }
                output.add(new Result(id, docs.get(id).title(), score));
            }
            output.sort(Comparator.comparingDouble(Result::score).reversed().thenComparing(Result::title).thenComparing(Result::id));
            return output;
        }
        int vocabulary() { return index.size(); }
        long postings() { return index.values().stream().mapToLong(Map::size).sum(); }
    }

    static List<Document> readFolder(Path dir) throws IOException {
        if (!Files.isDirectory(dir)) throw new IllegalArgumentException("Provide a folder of .txt or .md documents");
        try (var paths = Files.list(dir)) {
            var selected = paths.filter(Files::isRegularFile).filter(p -> p.toString().matches("(?i).*\\.(txt|md|markdown)$")).sorted().limit(1000).toList();
            var data = new ArrayList<Document>();
            for (Path path : selected) {
                if (Files.size(path) > 1_000_000) continue;
                data.add(new Document(path.getFileName().toString(), path.getFileName().toString().replaceFirst("\\.[^.]+$", ""), Files.readString(path, StandardCharsets.UTF_8)));
            }
            return data;
        }
    }

    static void check(boolean value, String name) {
        if (!value) throw new AssertionError(name);
        System.out.println("PASS " + name);
    }

    static void test() {
        var d = List.of(new Document("a","A","search engine search relevance ranking"),
                        new Document("b","B","search engine document retrieval"),
                        new Document("c","C","database storage data"),
                        new Document("d","D","relevance ranking algorithm"));
        var engine = new Engine(d);
        check(tokens("CAFÉ JavaScript 2027").equals(List.of("café","javascript","2027")), "Unicode and case normalization");
        check(engine.search(Query.parse("search ranking",false)).stream().map(Result::id).toList().equals(List.of("a")), "AND matching");
        check(engine.search(Query.parse("search ranking",true)).size()==3, "OR matching");
        check(engine.search(Query.parse("\"engine search\"",false)).get(0).id().equals("a"), "exact phrase");
        check(engine.search(Query.parse("\"eng\"",false)).isEmpty(), "no partial word");
        check(engine.search(Query.parse("search",false)).get(0).id().equals("a"), "term frequency ranking");
        check(engine.search(Query.parse("search absent",false)).isEmpty(), "missing term");
        check(engine.search(Query.parse("",false)).size()==4, "browse all");
        check(engine.vocabulary()>0 && engine.postings()>=engine.vocabulary(), "index statistics");
        check(new Engine(List.of()).search(Query.parse("search",false)).isEmpty(), "empty collection");
        boolean rejected=false;
        try { new Engine(List.of(d.get(0),d.get(0))); } catch (IllegalArgumentException ex) { rejected=true; }
        check(rejected,"duplicate identifiers rejected");
        System.out.println("11/11 Java self-tests passed.");
    }

    public static void main(String[] args) throws IOException {
        if (args.length == 1 && args[0].equals("--test")) { test(); return; }
        if (args.length < 2) {
            System.out.println("Usage: java java/IndexLab.java <folder> '<query>' [--any]\n       java java/IndexLab.java --test");
            return;
        }
        var engine = new Engine(readFolder(Path.of(args[0])));
        var results = engine.search(Query.parse(args[1], Arrays.asList(args).contains("--any")));
        System.out.printf(Locale.ROOT, "%d results, %d indexed terms, %d postings%n", results.size(), engine.vocabulary(), engine.postings());
        int rank=1;
        for (Result result : results) System.out.printf(Locale.ROOT, "%d. %.4f %s [%s]%n", rank++, result.score(), result.title(), result.id());
    }
}
