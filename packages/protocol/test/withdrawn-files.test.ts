import {describe, expect, it} from "vitest";

import {leaderboardcoupIocsFile, withdrawnSourcesFile} from "../src/withdrawn-files.js";

const skillsCsv = {
    path: "skills.csv",
    sha256: "aa",
    text: "host,skill,digest,url\r\nb.surge.sh,x,d,u\r\na.surge.sh,y,d,u\r\nb.surge.sh,z,d,u\r\n,w,d,u\r\n",
};
const kitCsv = {
    path: "kit.csv",
    sha256: "bb",
    text: "repo,skill,helper_sha256_prefix,repo_status\nOwner/Kit,x,0123abcd,gone\nowner/kit,y,NOTAHASH,live\n,z,,gone\n",
};

describe("leaderboardcoupIocsFile", () => {
    it("takes hosts and repositories from the CSVs, sorted and deduplicated, with each CSV's hash and rows", () => {
        const file = leaderboardcoupIocsFile(skillsCsv, kitCsv, "2026-12-23");
        expect(file.hosts).toEqual(["a.surge.sh", "b.surge.sh", "next-sdk.surge.sh", "relay-sync-oxc.surge.sh"]);
        expect(file.repos).toEqual(["owner/kit"]);
        expect(file.helperSha256Prefixes).toEqual(["0123abcd"]);
        expect(file.source.readOn).toBe("2026-12-23");
        expect(file.source.csv.map((csv) => [csv.sha256, csv.rows])).toEqual([
            ["aa", 4],
            ["bb", 3],
        ]);
    });

    it("refuses a CSV whose header is not the published one", () => {
        expect(() => leaderboardcoupIocsFile({...skillsCsv, text: "host,skill\nx,y\n"}, kitCsv, "d")).toThrow('skills.csv: expected the header "host,skill,digest,url"');
    });
});

describe("withdrawnSourcesFile", () => {
    it("lists every host, repository and source named by hand once, lower case, with the counts", () => {
        const iocs = leaderboardcoupIocsFile(skillsCsv, kitCsv, "2026-12-23");
        const file = withdrawnSourcesFile(iocs, [{source: " Owner/Kit ", where: "x"}, {source: "Hand/Made", where: "the post"}]);
        expect(file.sources).toEqual(["a.surge.sh", "b.surge.sh", "hand/made", "next-sdk.surge.sh", "owner/kit", "relay-sync-oxc.surge.sh"]);
        expect(file.counts).toEqual({hosts: 4, repos: 1, byHand: 2, sources: 6});
        expect(file.reason).toBe("listed by JFrog Security Research in its LeaderboardCoup report (2026-12-21)");
        expect(file.csv).toBe(iocs.source.csv);
    });
});
