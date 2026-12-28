"""curryxu-com-edge 模板的断言。"""

import fnmatch
import json
import os
import re
import unittest

import cfn

# CloudFront 托管策略的固定 ID（开发者指南 using-managed-cache-policies / -origin-request-policies）
CACHING_DISABLED = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad"
CACHING_OPTIMIZED = "658327ea-f89d-4fab-a63d-7e88639e58f6"
ALL_VIEWER = "216adef6-5c7f-47e4-b989-5492eafa07d3"

HOME_EDGE = os.path.join(os.path.dirname(cfn.CFN_DIR), os.pardir, "apps", "home", "edge")
HSTS = {"AccessControlMaxAgeSec": 31536000, "IncludeSubdomains": False, "Preload": False, "Override": True}


class EdgeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.template = cfn.load("edge.yaml")
        cls.resources = cls.template["Resources"]

    def one(self, kind):
        found = {k: v["Properties"] for k, v in self.resources.items() if v["Type"] == kind}
        self.assertEqual(len(found), 1, f"{kind}: {list(found)}")
        return next(iter(found.items()))

    def config(self):
        return self.one("AWS::CloudFront::Distribution")[1]["DistributionConfig"]

    def origin(self, behavior):
        found = [o for o in self.config()["Origins"] if o["Id"] == behavior["TargetOriginId"]]
        self.assertEqual(len(found), 1)
        return found[0]

    def behavior(self, pattern):
        behaviors = self.config()["CacheBehaviors"]
        # 多出来的行为会绕过默认行为的限制，整个列表一起比
        self.assertEqual([b["PathPattern"] for b in behaviors], ["/api/*", "/daily/*"])
        return next(b for b in behaviors if b["PathPattern"] == pattern)

    def api_behavior(self):
        return self.behavior("/api/*")

    def daily_behavior(self):
        return self.behavior("/daily/*")

    def function_of(self, behavior):
        """行为上唯一挂着的函数：(逻辑名, 属性)。"""
        associations = behavior["FunctionAssociations"]
        self.assertEqual([a["EventType"] for a in associations], ["viewer-request"])
        name, attribute = associations[0]["FunctionARN"]["Fn::GetAtt"]
        self.assertEqual(attribute, "FunctionMetadata.FunctionARN")
        self.assertEqual(self.resources[name]["Type"], "AWS::CloudFront::Function")
        return name, self.resources[name]["Properties"]

    def headers_policy(self, behavior):
        name = behavior["ResponseHeadersPolicyId"]["Ref"]
        self.assertEqual(self.resources[name]["Type"], "AWS::CloudFront::ResponseHeadersPolicy")
        return self.resources[name]["Properties"]["ResponseHeadersPolicyConfig"]


class InterfaceTest(EdgeTest):
    def test_parameters_and_outputs(self):
        self.assertEqual(
            set(self.template["Parameters"]),
            {
                "AlbDnsName",
                "AuthSecretArn",
                "AuthSecretVersionId",
                "CertificateArn",
                "AttachDomain",
            },
        )
        self.assertEqual(self.template["Parameters"]["AttachDomain"]["AllowedValues"], ["true", "false"])
        self.assertEqual(
            set(self.template["Outputs"]), {"DistributionId", "DistributionDomainName", "WebBucketName"}
        )


class BucketTest(EdgeTest):
    def statements(self):
        name, _ = self.one("AWS::S3::Bucket")
        _, policy = self.one("AWS::S3::BucketPolicy")
        self.assertEqual(policy["Bucket"], {"Ref": name})
        found = policy["PolicyDocument"]["Statement"]
        # 按 Action 归组会盖掉多出来的同名语句，先数个数
        self.assertEqual(len(found), 2, found)
        return {s["Action"]: s for s in found}

    def from_this_distribution(self):
        name, _ = self.one("AWS::CloudFront::Distribution")
        return {
            "AWS:SourceArn": {
                "Fn::Sub": "arn:${AWS::Partition}:cloudfront::${AWS::AccountId}:distribution/${" + name + "}"
            }
        }

    def test_private_bucket(self):
        """静态页面经 HTTPS 提供 / 明文、不存在的地址与直接读桶"""
        _, bucket = self.one("AWS::S3::Bucket")
        self.assertEqual(
            bucket["BucketName"], {"Fn::Sub": "curryxu-com-web-${AWS::AccountId}-${AWS::Region}"}
        )
        self.assertEqual(
            bucket["PublicAccessBlockConfiguration"],
            {
                "BlockPublicAcls": True,
                "BlockPublicPolicy": True,
                "IgnorePublicAcls": True,
                "RestrictPublicBuckets": True,
            },
        )

    def test_policy_only_two_grants_to_cloudfront_of_this_distribution(self):
        """静态页面经 HTTPS 提供 / 明文、不存在的地址与直接读桶"""
        statements = self.statements()
        self.assertEqual(sorted(statements), ["s3:GetObject", "s3:ListBucket"])
        for statement in statements.values():
            self.assertEqual(statement["Effect"], "Allow")
            self.assertEqual(statement["Principal"], {"Service": "cloudfront.amazonaws.com"})
            self.assertEqual(statement["Condition"]["StringEquals"], self.from_this_distribution())

    def test_read_only_site_prefix_releases_unreadable(self):
        name, _ = self.one("AWS::S3::Bucket")
        statement = self.statements()["s3:GetObject"]
        self.assertEqual(statement["Resource"], {"Fn::Sub": "${" + name + ".Arn}/site/*"})
        pattern = statement["Resource"]["Fn::Sub"].split("/", 1)[1]
        self.assertFalse(fnmatch.fnmatchcase("releases/abcd1234/index.html", pattern))

    def test_list_limited_to_site_prefix_without_breaking_404(self):
        """静态页面经 HTTPS 提供 / 明文、不存在的地址与直接读桶"""
        name, _ = self.one("AWS::S3::Bucket")
        statement = self.statements()["s3:ListBucket"]
        self.assertEqual(statement["Resource"], {"Fn::GetAtt": [name, "Arn"]})
        self.assertEqual(sorted(statement["Condition"]), ["StringEquals", "StringLikeIfExists"])
        # 缺文件的 GetObject 不带 prefix 参数：不带 IfExists 的条件会让 404 变回 403
        self.assertEqual(statement["Condition"]["StringLikeIfExists"], {"s3:prefix": "site/*"})

    def test_viewer_cannot_turn_a_request_into_a_bucket_listing(self):
        # 桶策略拦不住不带 prefix 的列举，靠分发只能发出对象请求
        behavior = self.config()["DefaultCacheBehavior"]
        self.assertEqual(self.origin(behavior)["OriginPath"], "/site")
        self.assertEqual(behavior["AllowedMethods"], ["GET", "HEAD"])
        self.assertEqual(behavior["CachePolicyId"], CACHING_OPTIMIZED)
        self.assertNotIn("OriginRequestPolicyId", behavior)
        self.assertNotIn("ForwardedValues", behavior)
        web = behavior["TargetOriginId"]
        self.assertNotIn(web, [b["TargetOriginId"] for b in self.config()["CacheBehaviors"]])


class DistributionTest(EdgeTest):
    def test_static_origin_is_bucket_through_oac(self):
        bucket, _ = self.one("AWS::S3::Bucket")
        oac, properties = self.one("AWS::CloudFront::OriginAccessControl")
        config = properties["OriginAccessControlConfig"]
        self.assertEqual(
            (config["OriginAccessControlOriginType"], config["SigningBehavior"], config["SigningProtocol"]),
            ("s3", "always", "sigv4"),
        )
        origin = self.origin(self.config()["DefaultCacheBehavior"])
        self.assertEqual(origin["DomainName"], {"Fn::GetAtt": [bucket, "RegionalDomainName"]})
        self.assertEqual(origin["OriginAccessControlId"], {"Fn::GetAtt": [oac, "Id"]})
        self.assertEqual(origin["S3OriginConfig"], {"OriginAccessIdentity": ""})

    def test_https_redirect_and_tls(self):
        """静态页面经 HTTPS 提供 / TLS 版本；明文、不存在的地址与直接读桶"""
        config = self.config()
        self.assertEqual(config["DefaultCacheBehavior"]["ViewerProtocolPolicy"], "redirect-to-https")
        self.assertEqual(self.api_behavior()["ViewerProtocolPolicy"], "redirect-to-https")
        self.assertEqual(
            config["ViewerCertificate"],
            {
                "AcmCertificateArn": {"Ref": "CertificateArn"},
                "SslSupportMethod": "sni-only",
                "MinimumProtocolVersion": "TLSv1.2_2021",
            },
        )

    def test_no_error_pages_and_no_default_root_object(self):
        """静态页面经 HTTPS 提供 / 明文、不存在的地址与直接读桶"""
        # 错误页会盖掉 /api 的 403、404；默认根对象会让改写函数看到 /index.html
        self.assertNotIn("CustomErrorResponses", self.config())
        self.assertNotIn("DefaultRootObject", self.config())

    def test_alias_only_when_attach_domain(self):
        """切换可验证可回退 / 切换前预检"""
        self.assertEqual(
            self.config()["Aliases"], {"Fn::If": ["HasDomain", ["curryxu.com"], {"Ref": "AWS::NoValue"}]}
        )
        self.assertEqual(
            self.template["Conditions"]["HasDomain"],
            {"Fn::Equals": [{"Ref": "AttachDomain"}, "true"]},
        )

    def test_api_origin_https_only_with_origin_secret(self):
        """静态页面经 HTTPS 提供 / TLS 版本"""
        origin = self.origin(self.api_behavior())
        self.assertEqual(origin["DomainName"], {"Ref": "AlbDnsName"})
        self.assertEqual(origin["CustomOriginConfig"]["OriginProtocolPolicy"], "https-only")
        self.assertEqual(origin["CustomOriginConfig"]["OriginSSLProtocols"], ["TLSv1.2"])
        self.assertEqual(
            origin["OriginCustomHeaders"],
            [
                {
                    "HeaderName": "X-Origin-Verify",
                    "HeaderValue": {
                        "Fn::Sub": "{{resolve:secretsmanager:${AuthSecretArn}:SecretString:"
                        "ORIGIN_SEND::${AuthSecretVersionId}}}"
                    },
                }
            ],
        )

    def test_api_behavior_uncached_forwards_everything(self):
        """接口与页面同源且只经 CDN / 经 CDN 访问接口"""
        behavior = self.api_behavior()
        self.assertEqual(behavior["CachePolicyId"], CACHING_DISABLED)
        self.assertEqual(behavior["OriginRequestPolicyId"], ALL_VIEWER)
        self.assertEqual(
            sorted(behavior["AllowedMethods"]),
            ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"],
        )

    def test_api_function_rewrites_origin_host(self):
        """接口与页面同源且只经 CDN / 经 CDN 访问接口"""
        _, function = self.function_of(self.api_behavior())
        self.assertEqual(function["FunctionConfig"]["Runtime"], "cloudfront-js-2.0")
        self.assertTrue(function["AutoPublish"])
        code = function["FunctionCode"]
        self.assertIn("cf.updateRequestOrigin(", code)
        # 回源域名是负载均衡的 DNS 名，Host、SNI、证书校验名都要指到本站域名
        self.assertIn("hostHeader: 'curryxu.com'", code)
        self.assertIn("sni: 'curryxu.com'", code)
        self.assertIn("allowedCertificateNames: ['curryxu.com']", code)
        # viewer-request 里 Host 只读，赋值会 502
        self.assertIsNone(re.search(r"headers(\.host|\['host'\])\s*=", code))

    def test_api_response_headers_only_hsts(self):
        config = self.headers_policy(self.api_behavior())
        self.assertEqual(set(config), {"Name", "SecurityHeadersConfig"})
        self.assertEqual(config["SecurityHeadersConfig"], {"StrictTransportSecurity": HSTS})

    def test_page_response_headers_match_headers_json(self):
        """静态页面经 HTTPS 提供 / 打开页面"""
        config = self.headers_policy(self.config()["DefaultCacheBehavior"])
        self.assertEqual(set(config), {"Name", "SecurityHeadersConfig"})
        with open(os.path.join(HOME_EDGE, "headers.json"), encoding="utf-8") as f:
            headers = json.load(f)
        # 策略配置还原成 HTTP 头再比：headers.json 增删改任何一项都会对不上
        security = dict(config["SecurityHeadersConfig"])
        actual = {}
        csp = security.pop("ContentSecurityPolicy")
        actual["Content-Security-Policy"] = csp["ContentSecurityPolicy"]
        hsts = security.pop("StrictTransportSecurity")
        self.assertEqual(hsts, HSTS)
        actual["Strict-Transport-Security"] = f"max-age={hsts['AccessControlMaxAgeSec']}"
        nosniff = security.pop("ContentTypeOptions")
        actual["X-Content-Type-Options"] = "nosniff"
        frame = security.pop("FrameOptions")
        actual["X-Frame-Options"] = frame["FrameOption"]
        referrer = security.pop("ReferrerPolicy")
        actual["Referrer-Policy"] = referrer["ReferrerPolicy"]
        self.assertEqual(security, {})
        for item in (csp, hsts, nosniff, frame, referrer):
            self.assertIs(item["Override"], True)
        self.assertEqual(actual, headers)


class PageFunctionTest(EdgeTest):
    def function(self):
        return self.function_of(self.config()["DefaultCacheBehavior"])[1]

    def test_inlined_code_is_byte_identical_to_source(self):
        with open(os.path.join(HOME_EDGE, "viewer-request.js"), "rb") as f:
            source = f.read()
        self.assertEqual(self.function()["FunctionCode"].encode("utf-8"), source)

    def test_published_with_runtime_2_and_deployable_name(self):
        function = self.function()
        # 源码用了 const 和模板字符串
        self.assertEqual(function["FunctionConfig"]["Runtime"], "cloudfront-js-2.0")
        self.assertTrue(function["AutoPublish"])
        # 部署角色只管得到这个前缀的函数
        self.assertTrue(function["Name"].startswith("curryxu-com-"), function["Name"])

    def test_code_within_cloudfront_size_quota(self):
        # 不可调的 10 KB 配额；超了只有部署时才知道
        self.assertLessEqual(len(self.function()["FunctionCode"].encode("utf-8")), 10 * 1024)

    def test_only_on_default_behavior(self):
        name, _ = self.function_of(self.config()["DefaultCacheBehavior"])
        api, _ = self.function_of(self.api_behavior())
        self.assertNotEqual(name, api)


class DailyTest(EdgeTest):
    """每日早报：另一个项目的桶经 /daily/* 只读公开。"""

    def test_behavior_is_read_only_and_uncached(self):
        """更新与撤下的生效时间"""
        behavior = self.daily_behavior()
        self.assertEqual(behavior["AllowedMethods"], ["GET", "HEAD"])
        self.assertEqual(behavior["ViewerProtocolPolicy"], "redirect-to-https")
        self.assertEqual(behavior["CachePolicyId"], CACHING_DISABLED)
        # 查询串、Cookie、请求头都不转发给源
        self.assertNotIn("OriginRequestPolicyId", behavior)
        self.assertNotIn("ForwardedValues", behavior)
        # 自建缓存策略要扩大部署权限
        self.assertNotIn("AWS::CloudFront::CachePolicy", [r["Type"] for r in self.resources.values()])

    def test_origin_is_public_prefix_of_the_aidaily_bucket(self):
        """公开范围限于公开副本 / 读不到原始早报、直接访问存储"""
        oac, _ = self.one("AWS::CloudFront::OriginAccessControl")
        origin = self.origin(self.daily_behavior())
        self.assertEqual(
            origin,
            {
                "Id": "daily",
                "DomainName": {
                    "Fn::Sub": "ai-daily-${AWS::AccountId}-${AWS::Region}.s3.${AWS::Region}.amazonaws.com"
                },
                "OriginPath": "/public",
                "OriginAccessControlId": {"Fn::GetAtt": [oac, "Id"]},
                "S3OriginConfig": {"OriginAccessIdentity": ""},
            },
        )

    def test_response_headers_match_daily_headers_json(self):
        """早报数据不可当网页打开"""
        config = self.headers_policy(self.daily_behavior())
        self.assertEqual(set(config), {"Name", "SecurityHeadersConfig", "CustomHeadersConfig"})
        self.assertEqual(config["Name"], "curryxu-com-daily")
        with open(os.path.join(HOME_EDGE, "daily-headers.json"), encoding="utf-8") as f:
            headers = json.load(f)
        security = dict(config["SecurityHeadersConfig"])
        actual = {}
        csp = security.pop("ContentSecurityPolicy")
        actual["Content-Security-Policy"] = csp["ContentSecurityPolicy"]
        hsts = security.pop("StrictTransportSecurity")
        self.assertEqual(hsts, HSTS)
        actual["Strict-Transport-Security"] = f"max-age={hsts['AccessControlMaxAgeSec']}"
        nosniff = security.pop("ContentTypeOptions")
        actual["X-Content-Type-Options"] = "nosniff"
        frame = security.pop("FrameOptions")
        actual["X-Frame-Options"] = frame["FrameOption"]
        referrer = security.pop("ReferrerPolicy")
        actual["Referrer-Policy"] = referrer["ReferrerPolicy"]
        self.assertEqual(security, {})
        custom = config["CustomHeadersConfig"]["Items"]
        for item in custom:
            actual[item["Header"]] = item["Value"]
        # 源站（aidaily 上传时写的对象元数据）不能盖掉任何一项
        for item in (csp, hsts, nosniff, frame, referrer, *custom):
            self.assertIs(item["Override"], True)
        self.assertEqual(actual, headers)

    def test_function_is_inlined_byte_identical_and_deployable(self):
        """早报数据不可当网页打开 / 其他文件名"""
        _, function = self.function_of(self.daily_behavior())
        with open(os.path.join(HOME_EDGE, "daily-request.js"), "rb") as f:
            source = f.read()
        self.assertEqual(function["FunctionCode"].encode("utf-8"), source)
        self.assertEqual(function["Name"], "curryxu-com-daily-paths")
        self.assertEqual(function["FunctionConfig"]["Runtime"], "cloudfront-js-2.0")
        self.assertTrue(function["AutoPublish"])
        self.assertLessEqual(len(source), 10 * 1024)


class DnsRecordTest(EdgeTest):
    def test_root_records_stay_outside_the_stack(self):
        # 记录早已存在，栈新建会失败；导入没有验证过
        self.assertNotIn("AWS::Route53::RecordSet", [r["Type"] for r in self.resources.values()])


if __name__ == "__main__":
    unittest.main()
