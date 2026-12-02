// mri 没有自带类型声明；它只有一个默认导出：极简的命令行参数解析器。
// 返回值是「参数名 → 字符串 | true」的记录（--flag 形式为 true，--key value 为字符串）。
declare module 'mri' {
  export interface MRIParsed {
    [key: string]: string | true | undefined
    _: string[]
  }
  export default function mri(argv?: string[], opts?: Record<string, unknown>): MRIParsed
}
