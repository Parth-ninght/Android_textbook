package com.writingapp.writer;

import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.util.concurrent.TimeUnit;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

// Android's HttpURLConnection cannot reliably send WebDAV methods such as MKCOL.
@CapacitorPlugin(name = "WriterDav")
public class WriterDavPlugin extends Plugin {
    private final OkHttpClient client = new OkHttpClient.Builder()
        .followRedirects(false)
        .callTimeout(120, TimeUnit.SECONDS)
        .readTimeout(90, TimeUnit.SECONDS)
        .writeTimeout(90, TimeUnit.SECONDS)
        .build();

    @PluginMethod
    public void request(PluginCall call) {
        getBridge().execute(() -> {
            try {
                String method = call.getString("method", "");
                String url = call.getString("url", "");
                Request.Builder request = new Request.Builder().url(url)
                    .header("Authorization", call.getString("authorization", ""))
                    .header("Cache-Control", "no-cache");
                RequestBody body = null;
                switch (method) {
                    case "PROPFIND":
                        request.header("Depth", "0");
                        break;
                    case "MKCOL":
                        break;
                    case "GET":
                        String ifNoneMatch = call.getString("ifNoneMatch");
                        if (ifNoneMatch != null) request.header("If-None-Match", ifNoneMatch);
                        break;
                    case "PUT":
                        String etag = call.getString("etag");
                        if (etag != null) request.header("If-Match", etag);
                        if (call.getBoolean("create", false)) request.header("If-None-Match", "*");
                        byte[] bytes = Base64.decode(call.getString("content", ""), Base64.DEFAULT);
                        body = RequestBody.create(MediaType.get("application/zip"), bytes);
                        break;
                    default:
                        call.reject("不支持的同步操作");
                        return;
                }
                try (Response response = client.newCall(request.method(method, body).build()).execute()) {
                    JSObject result = new JSObject();
                    result.put("status", response.code());
                    result.put("etag", response.header("ETag"));
                    if (method.equals("GET") && response.code() == 200) {
                        result.put("content", url.endsWith(".zip")
                            ? Base64.encodeToString(response.body().bytes(), Base64.NO_WRAP)
                            : response.body().string());
                    }
                    call.resolve(result);
                }
            } catch (IOException | IllegalArgumentException e) {
                call.reject("无法连接坚果云，请检查网络和 WebDAV 地址", e);
            }
        });
    }
}
